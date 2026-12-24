"""Native local stack runner for MAstry™ (zero Docker)."""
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
WEB_DIR = ROOT_DIR / "apps" / "web"


def is_port_in_use(port: int) -> bool:
    for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                s.settimeout(0.25)
                if s.connect_ex((host, port)) == 0:
                    return True
        except OSError:
            pass
    for family, bind_host in ((socket.AF_INET, "0.0.0.0"), (socket.AF_INET6, "::")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                s.bind((bind_host, port))
        except OSError:
            return True
    return False


def pick_free_port(preferred: int, exclude: set[int] | None = None) -> int:
    used = exclude or set()
    port = preferred
    while port in used or is_port_in_use(port):
        port += 1
    return port


def stream(prefix: str, pipe) -> None:
    try:
        for line in iter(pipe.readline, ""):
            if not line:
                break
            print(f"[{prefix}] {line}", end="", flush=True)
    finally:
        pipe.close()


def stop_proc(proc: subprocess.Popen, name: str) -> None:
    if proc.poll() is not None:
        return
    print(f"[runner] Stopping {name}...")
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    else:
        proc.terminate()


def main() -> int:
    parser = argparse.ArgumentParser(description="Run MAstry™ natively (no Docker).")
    parser.add_argument("--api-port", type=int, default=8000)
    parser.add_argument("--web-port", type=int, default=3001)
    parser.add_argument("--prod", action="store_true")
    parser.add_argument("--workers", type=int, default=1, help="Number of Uvicorn workers (default: 1, use 4+ for production)")
    args = parser.parse_args()

    uv = shutil.which("uv")
    pnpm = shutil.which("pnpm.cmd" if os.name == "nt" else "pnpm") or shutil.which("pnpm")
    if not uv or not pnpm:
        print("Both 'uv' and 'pnpm' are required on PATH.", file=sys.stderr)
        return 1

    api_port = pick_free_port(args.api_port)
    web_port = pick_free_port(args.web_port, {api_port})
    if api_port != args.api_port:
        print(f"[runner] Port {args.api_port} busy; using API port {api_port}.")
    if web_port != args.web_port:
        print(f"[runner] Port {args.web_port} busy; using Web port {web_port}.")

    procs: list[tuple[str, subprocess.Popen]] = []
    threads: list[threading.Thread] = []

    def spawn(name: str, cmd: list[str], cwd: Path, env: dict[str, str]) -> None:
        p = subprocess.Popen(cmd, cwd=str(cwd), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1)
        procs.append((name, p))
        t = threading.Thread(target=stream, args=(name, p.stdout), daemon=True)
        t.start()
        threads.append(t)

    try:
        api_env = os.environ.copy()
        api_env["WEB_ORIGIN"] = f"http://localhost:{web_port}"
        existing_pp = api_env.get("PYTHONPATH", "")
        api_env["PYTHONPATH"] = os.pathsep.join([str(ROOT_DIR), str(API_DIR)] + ([existing_pp] if existing_pp else []))
        api_cmd = [uv, "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", str(api_port)]
        if args.prod and args.workers > 1:
            api_cmd.extend(["--workers", str(args.workers)])
        if not args.prod:
            api_cmd.append("--reload")
        spawn("api", api_cmd, API_DIR, api_env)

        web_env = os.environ.copy()
        web_env["NEXT_PUBLIC_API_BASE_URL"] = f"http://localhost:{api_port}"
        if args.prod:
            subprocess.run([pnpm, "build"], cwd=str(WEB_DIR), env=web_env, check=True)
            web_cmd = [pnpm, "start", "-p", str(web_port)]
        else:
            web_cmd = [pnpm, "dev", "-p", str(web_port)]
        spawn("web", web_cmd, WEB_DIR, web_env)

        print(f"[runner] Website: http://localhost:{web_port} | API: http://localhost:{api_port} (Docs: /docs)")
        while True:
            for name, p in procs:
                code = p.poll()
                if code is not None:
                    return code
            time.sleep(0.5)
    except KeyboardInterrupt:
        return 0
    finally:
        for name, p in reversed(procs):
            stop_proc(p, name)
        for t in threads:
            t.join(timeout=1)


if __name__ == "__main__":
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    raise SystemExit(main())
