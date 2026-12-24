"""Multi-instance deployment script for horizontal scaling.

This script starts multiple API instances on different ports, which can then
be load-balanced using nginx or Caddy for true horizontal scaling.

Usage:
    python infrastructure/scripts/start_cluster.py --instances 4 --start-port 8000

Configuration:
    - NUM_WORKERS: Workers per instance (e.g., 4 instances × 4 workers = 16 total workers)
    - REDIS_URL: Required for distributed caching and rate limiting
    - DATABASE_READ_REPLICA_URL: Optional for read query offloading
"""
from __future__ import annotations

import argparse
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
API_DIR = ROOT_DIR / "apps" / "api"


def is_port_in_use(port: int) -> bool:
    """Check if a port is already in use."""
    for family in (socket.AF_INET, socket.AF_INET6):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                s.settimeout(0.25)
                if s.connect_ex(("127.0.0.1", port)) == 0:
                    return True
        except OSError:
            pass
    return False


def pick_free_port(preferred: int) -> int:
    """Find a free port starting from preferred."""
    port = preferred
    while is_port_in_use(port):
        port += 1
    return port


def stream_output(prefix: str, pipe) -> None:
    """Stream process output with a prefix."""
    try:
        for line in iter(pipe.readline, ""):
            if not line:
                break
            print(f"[{prefix}] {line}", end="", flush=True)
    finally:
        try:
            pipe.close()
        except Exception:
            pass


def stop_process(proc: subprocess.Popen, name: str) -> None:
    """Stop a process gracefully."""
    if proc.poll() is not None:
        return
    print(f"[cluster] Stopping {name}...")
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Start multiple MAstry API instances for horizontal scaling."
    )
    parser.add_argument(
        "--instances",
        type=int,
        default=4,
        help="Number of API instances to start (default: 4)",
    )
    parser.add_argument(
        "--start-port",
        type=int,
        default=8000,
        help="Starting port number (default: 8000)",
    )
    parser.add_argument(
        "--workers-per-instance",
        type=int,
        default=1,
        help="Workers per instance (default: 1, use 2-4 for production)",
    )
    parser.add_argument(
        "--prod",
        action="store_true",
        help="Production mode (no auto-reload)",
    )
    args = parser.parse_args()

    # Check for Redis (required for horizontal scaling)
    redis_url = os.environ.get("REDIS_URL")
    if not redis_url:
        print(
            "[cluster] WARNING: REDIS_URL not set. Distributed caching and rate limiting will be disabled.",
            file=sys.stderr,
        )
        print("[cluster] For horizontal scaling, set REDIS_URL to a Redis instance.", file=sys.stderr)
        response = input("[cluster] Continue anyway? (y/N): ")
        if response.lower() != "y":
            return 1

    # Check for Python and uv
    uv = os.environ.get("UV_PATH") or shutil.which("uv")
    if not uv:
        print("[cluster] ERROR: 'uv' not found on PATH.", file=sys.stderr)
        return 1

    print(f"[cluster] Starting {args.instances} instances with {args.workers_per_instance} workers each")
    print(f"[cluster] Total workers: {args.instances * args.workers_per_instance}")
    print(f"[cluster] Starting from port {args.start_port}")

    procs = []
    threads = []

    # Start each instance
    for i in range(args.instances):
        port = pick_free_port(args.start_port + i)
        instance_name = f"api-{i+1}"

        env = os.environ.copy()
        env["PYTHONPATH"] = os.pathsep.join([str(ROOT_DIR), str(API_DIR)])

        cmd = [uv, "run", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)]

        if args.prod and args.workers_per_instance > 1:
            cmd.extend(["--workers", str(args.workers_per_instance)])
        if not args.prod:
            cmd.append("--reload")

        print(f"[cluster] Starting {instance_name} on port {port}...")

        proc = subprocess.Popen(
            cmd,
            cwd=str(API_DIR),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        procs.append((instance_name, proc))

        # Stream output in background thread
        thread = threading.Thread(target=stream_output, args=(instance_name, proc.stdout), daemon=True)
        thread.start()
        threads.append(thread)

        # Wait a bit before starting next instance
        time.sleep(0.5)

    print(f"[cluster] All {args.instances} instances started")
    print(f"[cluster] Instance ports: {[p for _, p in [(i+1, pick_free_port(args.start_port + i)) for i in range(args.instances)]]}")
    print(f"[cluster] Configure your load balancer to distribute traffic across these ports")
    print(f"[cluster] Press Ctrl+C to stop all instances")

    # Wait for all processes
    try:
        while True:
            for name, proc in procs:
                code = proc.poll()
                if code is not None:
                    print(f"[cluster] Instance {name} exited with code {code}")
                    return code
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\n[cluster] Shutting down all instances...")
        return 0
    finally:
        for name, proc in reversed(procs):
            stop_process(proc, name)
        for thread in threads:
            thread.join(timeout=1)


if __name__ == "__main__":
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    sys.exit(main())
