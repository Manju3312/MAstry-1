"""RBAC, Razorpay HMAC webhook verification, DPDP privacy controls, and support ticket tests."""
from __future__ import annotations

import hashlib
import hmac
import os
import tempfile
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-sec-test-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_rbac_blocks_privilege_escalation():
    with TestClient(app) as client:
        stu_login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        stu_headers = _auth(stu_login.json()["access_token"])

        assert client.get("/api/v1/admin/overview", headers=stu_headers).status_code == 403
        assert client.get("/api/v1/recruiter/dashboard", headers=stu_headers).status_code == 403
        assert client.get("/api/v1/campus/dashboard", headers=stu_headers).status_code == 403

        # Unauthenticated private endpoints return 401 on a fresh client without cookies
        with TestClient(app) as anon_client:
            assert anon_client.get("/api/v1/auth/me").status_code == 401
            assert anon_client.get("/api/v1/applications").status_code == 401


def test_razorpay_webhook_hmac_verification():
    original_secret = settings.razorpay_webhook_secret
    settings.razorpay_webhook_secret = "mastry-razorpay-webhook-test-secret"
    body = b'{"event":"payment.captured","payload":{"order_id":"order_123"}}'
    good_sig = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    try:
        with TestClient(app) as client:
            bad = client.post(
                "/api/v1/billing/webhooks/razorpay",
                content=body,
                headers={"X-Razorpay-Signature": "forged-signature", "Content-Type": "application/json"},
            )
            assert bad.status_code == 400

            good = client.post(
                "/api/v1/billing/webhooks/razorpay",
                content=body,
                headers={"X-Razorpay-Signature": good_sig, "Content-Type": "application/json"},
            )
            assert good.status_code == 200
            assert good.json()["verified"] is True
    finally:
        settings.razorpay_webhook_secret = original_secret


def test_dpdp_minor_guardian_requirement_deletion_and_support():
    with TestClient(app) as client:
        minor_no_guardian = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Junior Learner",
                "email": f"minor-fail-{os.getpid()}@mastry-demo.example",
                "password": "StrongPassword!1",
                "account_type": "student",
                "accepted_terms": True,
                "is_minor": True,
            },
        )
        assert minor_no_guardian.status_code == 422

        del_email = f"dpdp-del-{os.getpid()}@mastry-demo.example"
        stu = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "DPDP Principal",
                "email": del_email,
                "password": "StrongPassword!1",
                "account_type": "student",
                "accepted_terms": True,
            },
        )
        assert stu.status_code == 201
        headers = _auth(stu.json()["access_token"])

        ticket = client.post(
            "/api/v1/support/tickets",
            headers=headers,
            json={"email": del_email, "subject": "Data export request", "message": "Please share DPDP data summary."},
        )
        assert ticket.status_code == 201

        deleted = client.delete("/api/v1/profiles/me", headers=headers)
        assert deleted.status_code == 200
