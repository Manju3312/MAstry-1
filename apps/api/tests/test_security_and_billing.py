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


def test_real_mode_bootstrap_and_integration_guards():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.core.config import settings
    from app.core.database import Base, normalize_db_url
    from app.integrations.email import email_configured, send_transactional_email
    from app.integrations.razorpay_client import create_razorpay_order, razorpay_configured
    from app.integrations.supabase_client import storage_configured, upload_resume_object
    from app.models.entities import Community, Job, Plan, Profile, Role
    from app.services.seed import bootstrap_system_catalog

    pg_url, pg_args, is_sq = normalize_db_url("postgresql://postgres.ref:pw@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true")
    assert pg_url.startswith("postgresql+psycopg://")
    assert "pgbouncer" not in pg_url
    assert "sslmode=require" in pg_url
    assert pg_args == {"prepare_threshold": None}
    assert is_sq is False

    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    with Session() as db:
        bootstrap_system_catalog(db)
        assert db.query(Role).count() == 5
        assert db.query(Plan).count() == 4
        assert db.query(Profile).count() == 0
        assert db.query(Job).count() == 0
        assert db.query(Community).count() == 0

    assert email_configured() is False
    assert send_transactional_email("a@example.com", "Test", "<p>Hi</p>", "Hi")["sent"] is False
    assert razorpay_configured() is False
    try:
        create_razorpay_order(499, "rcpt_1")
        assert False, "Expected RuntimeError when Razorpay keys are unconfigured"
    except RuntimeError:
        pass

    prev_sec, prev_srv = settings.supabase_secret_key, settings.supabase_service_role_key
    try:
        settings.supabase_secret_key = ""
        settings.supabase_service_role_key = ""
        assert storage_configured() is False
        assert upload_resume_object("u/test.txt", b"hi", "text/plain")["uploaded"] is False
    finally:
        settings.supabase_secret_key, settings.supabase_service_role_key = prev_sec, prev_srv
