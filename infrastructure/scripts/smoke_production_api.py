"""Smoke-test the deployed MAstry API and (optionally) a real profile save.

Required:
  API_BASE_URL=https://<your-render-api-host>
Optional:
  MASTRY_SMOKE_TOKEN=<JWT for a student test account>

The profile test temporarily adds a private marker under social_links, verifies
it can be read back, and restores the original JSON value in a finally block.
Never pass tokens on the command line or commit them to the repository.
"""
from __future__ import annotations

import os
import sys
import time
from typing import Any

import httpx


def fail(message: str) -> int:
    print(f"FAIL: {message}", file=sys.stderr)
    return 1


def main() -> int:
    base_url = os.getenv("API_BASE_URL", "").strip().rstrip("/")
    token = os.getenv("MASTRY_SMOKE_TOKEN", "").strip()

    if not base_url:
        return fail("Set API_BASE_URL to the deployed Render API origin.")

    timeout = httpx.Timeout(15.0, connect=8.0)
    headers = {"Accept": "application/json"}

    try:
        with httpx.Client(base_url=base_url, timeout=timeout, follow_redirects=True) as client:
            health_response = client.get("/health", headers=headers)
            health_response.raise_for_status()
            health: dict[str, Any] = health_response.json()
            database = health.get("database") or {}

            if health.get("status") != "healthy":
                return fail(f"API returned an unhealthy status: {health!r}")
            if not database.get("connected"):
                return fail(f"Database connection is not healthy: {database!r}")
            if database.get("backend") != "postgresql":
                return fail(
                    "Production API is not using PostgreSQL. "
                    f"Reported database: {database!r}"
                )
            if database.get("target") != "supabase-postgresql":
                return fail(
                    "API is connected to PostgreSQL but does not report the "
                    f"configured Supabase target: {database!r}"
                )
            if health.get("supabase_project_configured") is not True:
                return fail("SUPABASE_URL is not configured in the deployed API.")

            print("PASS: deployed API health is healthy.")
            print(
                "PASS: database is connected to Supabase PostgreSQL "
                f"(database={database.get('database_name')!r}, "
                f"schema={database.get('schema')!r})."
            )

            if not token:
                print(
                    "SKIP: profile save/read-back test. Set MASTRY_SMOKE_TOKEN "
                    "to a JWT for a student test account to run it."
                )
                return 0

            auth_headers = {
                **headers,
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            profile_response = client.get("/api/v1/profiles/me", headers=auth_headers)
            profile_response.raise_for_status()
            profile: dict[str, Any] = profile_response.json()

            original_links = profile.get("social_links")
            if not isinstance(original_links, dict):
                original_links = {}
            original_links = dict(original_links)

            marker_key = "__mastry_live_smoke__"
            if marker_key in original_links:
                return fail(
                    "The test marker already exists in this profile. "
                    "Remove it manually before rerunning; no profile was changed."
                )

            temporary_links = {
                **original_links,
                marker_key: f"verified-{int(time.time())}",
            }
            try:
                save_response = client.put(
                    "/api/v1/profiles/me",
                    headers=auth_headers,
                    json={"social_links": temporary_links},
                )
                save_response.raise_for_status()

                read_response = client.get(
                    "/api/v1/profiles/me", headers=auth_headers
                )
                read_response.raise_for_status()
                saved_profile = read_response.json()
                if saved_profile.get("social_links") != temporary_links:
                    raise RuntimeError(
                        "Profile PUT returned, but the subsequent GET did not "
                        "return the exact saved social_links value."
                    )
                print("PASS: authenticated profile save and read-back succeeded.")
            finally:
                # Always attempt restoration, even if PUT succeeded but a later
                # response/read-back assertion failed.
                restore_response = client.put(
                    "/api/v1/profiles/me",
                    headers=auth_headers,
                    json={"social_links": original_links},
                )
                restore_response.raise_for_status()
                restored_response = client.get(
                    "/api/v1/profiles/me", headers=auth_headers
                )
                restored_response.raise_for_status()
                restored_profile = restored_response.json()
                if restored_profile.get("social_links") != original_links:
                    raise RuntimeError(
                        "Profile smoke-test marker could not be fully restored. "
                        "Restore the original social_links JSON on this account."
                    )
                print("PASS: original profile data was restored after the test.")

            return 0

    except httpx.HTTPStatusError as exc:
        response = exc.response
        detail = response.text[:1200]
        return fail(
            f"HTTP {response.status_code} from {response.request.method} "
            f"{response.request.url.path}: {detail}"
        )
    except httpx.HTTPError as exc:
        return fail(f"Could not reach deployed API at {base_url}: {exc}")
    except (ValueError, TypeError) as exc:
        return fail(f"API returned an invalid response: {exc}")
    except RuntimeError as exc:
        return fail(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
