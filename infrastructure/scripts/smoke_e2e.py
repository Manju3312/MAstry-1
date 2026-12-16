"""End-to-end live HTTP smoke verification for a running local MAstry™ stack (no Docker)."""
from __future__ import annotations

import os
import sys
import httpx


def run_smoke(api_url: str, web_url: str) -> int:
    with httpx.Client(timeout=10.0) as client:
        health = client.get(f"{api_url}/health")
        assert health.status_code == 200 and health.json().get("status") == "healthy", health.text

        jobs = client.get(f"{api_url}/api/v1/jobs")
        assert jobs.status_code == 200 and len(jobs.json().get("items", [])) >= 1, jobs.text

        login = client.post(
            f"{api_url}/api/v1/auth/login",
            json={"email": "student@mastry.in", "password": "Demo@12345"},
        )
        assert login.status_code == 200, login.text
        token = login.json()["access_token"]

        profile = client.get(f"{api_url}/api/v1/profiles/me", headers={"Authorization": f"Bearer {token}"})
        assert profile.status_code == 200 and profile.json().get("email") == "student@mastry.in"

        home = client.get(web_url)
        assert home.status_code == 200 and "MAstry" in home.text, home.status_code

    print("SMOKE PASS: API health, jobs catalog, auth login, profile API, and Next.js frontend all healthy.")
    return 0


if __name__ == "__main__":
    api = os.getenv("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
    web = os.getenv("WEB_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
    try:
        raise SystemExit(run_smoke(api, web))
    except Exception as exc:
        print(f"SMOKE FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
