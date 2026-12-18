"""Rate limiting helpers.

Limits are enforced only when APP_ENV=production so local development and
the test-suite are never throttled. Endpoints opt in via the `limit` decorator.
"""
from __future__ import annotations

from collections.abc import Callable

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import settings

limiter = Limiter(key_func=get_remote_address)


def limit(rule: str) -> Callable:
    """Apply a slowapi rate limit in production; no-op elsewhere."""
    def decorator(fn: Callable) -> Callable:
        if settings.app_env.lower() == "production":
            return limiter.limit(rule)(fn)
        return fn
    return decorator
