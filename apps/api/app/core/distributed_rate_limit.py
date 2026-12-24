"""Distributed rate limiting using Redis for horizontal scaling.

This enables rate limiting across multiple API instances sharing the same Redis.
"""
from __future__ import annotations

import logging
from typing import Callable

from fastapi import Request, Response
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.core.cache import get_redis_client, increment, get_ttl, set
from app.core.config import settings

logger = logging.getLogger("mastry.rate_limit")


class RedisRateLimiter:
    """Distributed rate limiter using Redis sliding window."""

    def __init__(self):
        self.enabled = bool(settings.redis_url) and settings.app_env.lower() == "production"

    async def is_allowed(
        self,
        key: str,
        limit: int,
        period: int,
    ) -> tuple[bool, int, int]:
        """
        Check if request is allowed using sliding window algorithm.

        Args:
            key: Unique identifier (e.g., IP address)
            limit: Max requests allowed
            period: Time window in seconds

        Returns:
            (allowed, remaining, reset_time)
        """
        if not self.enabled:
            return True, limit - 1, 0

        client = get_redis_client()
        if not client:
            # Fallback to local rate limiting
            return True, limit - 1, 0

        try:
            import time
            now = int(time.time())
            window_start = now - period

            # Use sorted set for sliding window
            pipe = client.pipeline()
            pipe.zremrangebyscore(key, 0, window_start)  # Remove old entries
            pipe.zcard(key)  # Count current requests
            pipe.zadd(key, {str(now): now})  # Add current request
            pipe.expire(key, period)  # Set expiry
            results = await pipe.execute()

            current_count = results[1]
            remaining = max(0, limit - current_count)
            reset_time = now + period

            if current_count > limit:
                return False, 0, reset_time

            return True, remaining, reset_time

        except Exception as e:
            logger.error(f"Redis rate limit error: {e}")
            # Allow request on error (fail open)
            return True, limit - 1, 0


redis_limiter = RedisRateLimiter()


# Fallback to slowapi for local rate limiting
limiter = Limiter(key_func=get_remote_address)


def distributed_limit(rule: str) -> Callable:
    """
    Apply distributed rate limit in production with Redis; fallback to slowapi locally.

    Rule format: "X/period" where period is s (second), m (minute), h (hour), d (day)
    Examples: "100/minute", "1000/hour", "10000/day"
    """
    def decorator(fn: Callable) -> Callable:
        if settings.app_env.lower() != "production":
            # Use slowapi in development
            return limiter.limit(rule)(fn)

        # Parse rule
        parts = rule.split("/")
        if len(parts) != 2:
            logger.warning(f"Invalid rate limit rule: {rule}, using local limit")
            return limiter.limit(rule)(fn)

        limit_str, period_str = parts
        try:
            limit = int(limit_str)
        except ValueError:
            logger.warning(f"Invalid rate limit number: {limit_str}")
            return limiter.limit(rule)(fn)

        period_map = {"s": 1, "second": 1, "m": 60, "minute": 60, "h": 3600, "hour": 3600, "d": 86400, "day": 86400}
        period = period_map.get(period_str.lower())
        if period is None:
            logger.warning(f"Invalid rate limit period: {period_str}")
            return limiter.limit(rule)(fn)

        async def wrapped(request: Request, *args, **kwargs):
            key = get_remote_address(request)
            allowed, remaining, reset_time = await redis_limiter.is_allowed(key, limit, period)

            if not allowed:
                raise RateLimitExceeded(f"Rate limit exceeded: {rule}")

            # Add rate limit headers
            response = await fn(request, *args, **kwargs)
            if isinstance(response, Response):
                response.headers["X-RateLimit-Limit"] = str(limit)
                response.headers["X-RateLimit-Remaining"] = str(remaining)
                response.headers["X-RateLimit-Reset"] = str(reset_time)

            return response

        # Preserve original function metadata
        wrapped.__name__ = fn.__name__
        wrapped.__module__ = fn.__module__
        wrapped.__doc__ = fn.__doc__

        return wrapped

    return decorator
