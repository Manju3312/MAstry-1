"""Rate limiting helpers.

Limits are enforced only when APP_ENV=production so local development and
the test-suite are never throttled. Endpoints opt in via the `limit` decorator.

When REDIS_URL is configured in production, distributed rate limiting is used
for horizontal scaling across multiple API instances.
"""
from __future__ import annotations

from collections.abc import Callable

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import settings

limiter = Limiter(key_func=get_remote_address)


def limit(rule: str) -> Callable:
    """Apply a slowapi rate limit in production; no-op elsewhere.

    If REDIS_URL is configured, use distributed rate limiting instead.
    """
    def decorator(fn: Callable) -> Callable:
        if settings.app_env.lower() != "production":
            return fn

        # Use distributed rate limiting if Redis is available
        if settings.redis_url:
            try:
                from app.core.distributed_rate_limit import distributed_limit
                return distributed_limit(rule)(fn)
            except ImportError:
                pass

        # Fallback to local slowapi
        return limiter.limit(rule)(fn)
    return decorator
