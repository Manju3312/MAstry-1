"""Production startup script with Gunicorn + Uvicorn workers for higher concurrency.

This script provides better process management than uvicorn --workers alone,
including graceful shutdowns, worker restarts, and better signal handling.

Usage:
    uv run python infrastructure/scripts/start_production.py

Environment variables:
    NUM_WORKERS: Number of worker processes (default: 4)
    PORT: Port to listen on (default: 8000)
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
API_DIR = ROOT_DIR / "apps" / "api"

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

# Import after adding to path
from app.core.config import settings


def get_worker_count() -> int:
    """Calculate optimal worker count based on CPU cores and configuration."""
    # Environment variable takes precedence
    env_workers = os.environ.get("NUM_WORKERS")
    if env_workers:
        try:
            return int(env_workers)
        except ValueError:
            pass

    # Default to configured value or sensible default
    if settings.num_workers > 1:
        return settings.num_workers

    # Fallback: (2 x CPU cores) + 1, as per Gunicorn recommendation
    try:
        import multiprocessing
        return (multiprocessing.cpu_count() * 2) + 1
    except Exception:
        return 4


def main() -> None:
    """Start Gunicorn with Uvicorn workers."""
    import multiprocessing

    num_workers = get_worker_count()
    port = int(os.environ.get("PORT", "8000"))
    bind = f"0.0.0.0:{port}"

    # Gunicorn configuration optimized for FastAPI/Uvicorn
    cmd = [
        "gunicorn",
        "app.main:app",
        f"--workers={num_workers}",
        f"--worker-class=uvicorn.workers.UvicornWorker",
        f"--bind={bind}",
        "--worker-connections=1000",  # Max concurrent connections per worker
        "--max-requests=1000",  # Restart worker after 1000 requests (memory leak protection)
        "--max-requests-jitter=100",  # Add randomness to prevent all workers restarting at once
        "--timeout=120",  # Request timeout (higher for AI operations)
        "--keepalive=5",  # Keep idle connections alive for 5 seconds
        "--access-logfile=-",  # Log to stdout
        "--error-logfile=-",  # Log to stderr
        "--log-level=info",
        "--preload",  # Load app before forking workers (memory efficiency)
    ]

    print(f"[MAstry Production] Starting with {num_workers} workers on {bind}")
    print(f"[MAstry Production] Database pool size: {num_workers * 5}, max overflow: {num_workers * 10}")

    os.execvp("gunicorn", cmd)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[MAstry Production] Shutting down gracefully...")
        sys.exit(0)
    except Exception as e:
        print(f"[MAstry Production] Error: {e}", file=sys.stderr)
        sys.exit(1)
