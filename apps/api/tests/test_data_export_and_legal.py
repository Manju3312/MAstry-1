"""Tests for DPDP data export endpoint and grievance/support ticket submission."""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-legal-export-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seed import DEMO_PASSWORD  # noqa: E402


def test_data_export_requires_auth_and_is_user_scoped():
    with TestClient(app) as client:
        unauth = client.get("/api/v1/profiles/me/export")
        assert unauth.status_code == 401

        with patch("app.api.v1.auth.supabase_admin_configured", return_value=False):
            login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": DEMO_PASSWORD})
        assert login.status_code == 200, login.text
        token = login.json()["access_token"]

        exp = client.get("/api/v1/profiles/me/export", headers={"Authorization": f"Bearer {token}"})
        assert exp.status_code == 200
        assert "application/json" in exp.headers.get("content-type", "")
        assert "mastry-data-export.json" in exp.headers.get("content-disposition", "")

        data = json.loads(exp.text)
        assert data["profile"]["email"] == "student@mastry.in"
        assert "password_hash" not in exp.text
        assert isinstance(data["resumes"], list)
        assert isinstance(data["applications"], list)
        assert isinstance(data["consents"], list)
        assert isinstance(data["ai_memory_items"], list)


def test_grievance_ticket_accepts_submission():
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/support/tickets",
            json={
                "email": "visitor@example.com",
                "subject": "[Privacy / Data Request (DPDP)] Data access inquiry",
                "message": "Please confirm how to export my stored records.",
            },
        )
        assert res.status_code == 201
        body = res.json()
        assert body["id"]
        assert body["status"] == "open"
