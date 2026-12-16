"""Lightweight health check and readiness probe for MAstry™ native services."""
from __future__ import annotations

import os
import sys
import httpx


def main() -> int:
    api_base = os.getenv("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
    try:
        r = httpx.get(f"{api_base}/health", timeout=5.0)
        r.raise_for_status()
        payload = r.json()
        print(f"OK: {payload}")
        return 0 if payload.get("status") == "healthy" else 1
    except Exception as exc:
        print(f"FAIL: Health probe failed for {api_base}/health: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
