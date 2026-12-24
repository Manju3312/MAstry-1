"""Redis-based distributed cache for horizontal scaling.

This cache is shared across all API instances, enabling:
- Distributed session storage
- Shared rate limiting counters
- Query result caching
- WebSocket presence coordination
"""
from __future__ import annotations

import json
import logging
from typing import Any

import redis.asyncio as redis
from app.core.config import settings

logger = logging.getLogger("mastry.cache")

_redis_client: redis.Redis | None = None


def get_redis_client() -> redis.Redis | None:
    """Get or create the Redis client (singleton)."""
    global _redis_client
    if _redis_client is None:
        if not settings.redis_url:
            logger.info("Redis not configured (REDIS_URL not set). Cache disabled.")
            return None
        try:
            _redis_client = redis.from_url(
                settings.redis_url,
                encoding="utf-8",
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
                retry_on_timeout=True,
            )
            logger.info("Redis cache connected successfully.")
        except Exception as e:
            logger.error(f"Failed to connect to Redis: {e}")
            _redis_client = None
    return _redis_client


async def get(key: str) -> Any | None:
    """Get a value from cache."""
    client = get_redis_client()
    if not client:
        return None
    try:
        value = await client.get(key)
        if value is None:
            return None
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value
    except Exception as e:
        logger.debug(f"Cache get error for key {key}: {e}")
        return None


async def set(key: str, value: Any, ttl: int = 300) -> bool:
    """Set a value in cache with TTL (seconds)."""
    client = get_redis_client()
    if not client:
        return False
    try:
        serialized = json.dumps(value) if not isinstance(value, (str, int, float, bool)) else value
        await client.setex(key, ttl, serialized)
        return True
    except Exception as e:
        logger.debug(f"Cache set error for key {key}: {e}")
        return False


async def delete(key: str) -> bool:
    """Delete a key from cache."""
    client = get_redis_client()
    if not client:
        return False
    try:
        await client.delete(key)
        return True
    except Exception as e:
        logger.debug(f"Cache delete error for key {key}: {e}")
        return False


async def increment(key: str, amount: int = 1) -> int:
    """Increment a counter atomically."""
    client = get_redis_client()
    if not client:
        return 0
    try:
        return await client.incrby(key, amount)
    except Exception as e:
        logger.debug(f"Cache increment error for key {key}: {e}")
        return 0


async def get_ttl(key: str) -> int:
    """Get remaining TTL for a key."""
    client = get_redis_client()
    if not client:
        return -1
    try:
        return await client.ttl(key)
    except Exception as e:
        logger.debug(f"Cache TTL error for key {key}: {e}")
        return -1


async def exists(key: str) -> bool:
    """Check if a key exists."""
    client = get_redis_client()
    if not client:
        return False
    try:
        return await client.exists(key) > 0
    except Exception as e:
        logger.debug(f"Cache exists error for key {key}: {e}")
        return False


async def close() -> None:
    """Close the Redis connection."""
    global _redis_client
    if _redis_client:
        try:
            await _redis_client.close()
            _redis_client = None
            logger.info("Redis cache connection closed.")
        except Exception as e:
            logger.error(f"Error closing Redis: {e}")
