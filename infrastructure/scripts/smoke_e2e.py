"""End-to-end live HTTP smoke verification for a clean MAstry™ stack (no fake data)."""
from __future__ import annotations

import os
import sys
import httpx


def run_smoke(api_url: str, web_url: str) -> int:
    with httpx.Client(timeout=10.0) as client:
        health = client.get(f"{api_url}/health")
        assert health.status_code == 200 and health.json().get("status") == "healthy", health.text

        stats = client.get(f"{api_url}/api/v1/stats/public")
        assert stats.status_code == 200 and "verified_jobs" in stats.json(), stats.text

        jobs = client.get(f"{api_url}/api/v1/jobs")
        assert jobs.status_code == 200 and "items" in jobs.json(), jobs.text

        plans = client.get(f"{api_url}/api/v1/billing/plans")
        assert plans.status_code == 200 and len(plans.json()) == 4, plans.text

        home = client.get(web_url)
        assert home.status_code == 200 and "MAstry" in home.text, home.status_code

    print("SMOKE PASS: API health, public stats, jobs catalog, billing catalog, and Next.js frontend all healthy.")
    return 0


if __name__ == "__main__":
    api = os.getenv("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
    web = os.getenv("WEB_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
    try:
        raise SystemExit(run_smoke(api, web))
    except Exception as exc:
        print(f"SMOKE FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
