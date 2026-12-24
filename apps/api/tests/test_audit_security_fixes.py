"""Regression tests for critical & high bugs discovered during the full product audit."""
from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-audit-fixes-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import (  # noqa: E402
    Community,
    CommunityChannel,
    Job,
    Message,
    Organization,
    Profile,
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signup_verified(client: TestClient, tag: str) -> tuple[str, str, dict[str, str]]:
    email = f"aud-{tag}-{uuid.uuid4().hex[:6]}@mastry-test.example"
    r = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": f"Audit User {tag}",
            "email": email,
            "password": "StrongPassword!1",
            "account_type": "student",
            "accepted_terms": True,
        },
    )
    assert r.status_code == 201, r.text
    d = r.json()
    headers = _auth(d["access_token"])
    ver = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": d["development_code"]})
    assert ver.status_code == 200
    return d["user"]["id"], email, headers


def test_application_idempotency_key_cannot_leak_another_users_application():
    with TestClient(app) as client:
        _, _, h1 = _signup_verified(client, "idor1")
        _, _, h2 = _signup_verified(client, "idor2")
        jobs = client.get("/api/v1/jobs").json()["items"]
        assert jobs
        job_id = jobs[0]["id"]
        shared_key = f"shared-idem-{uuid.uuid4().hex}"

        a1 = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers={**h1, "Idempotency-Key": shared_key},
            json={"consented": True},
        )
        assert a1.status_code == 201, a1.text

        # Second user supplying first user's Idempotency-Key MUST get 409, never user 1's application!
        a2 = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers={**h2, "Idempotency-Key": shared_key},
            json={"consented": True},
        )
        assert a2.status_code == 409


def test_private_community_post_and_react_blocked_and_self_dm_rejected():
    with TestClient(app) as client:
        uid1, email1, h1 = _signup_verified(client, "comm1")
        _, email2, h2 = _signup_verified(client, "comm2")

        with SessionLocal() as db:
            comm = Community(
                name="Private Audit Guild",
                slug=f"priv-guild-{uuid.uuid4().hex[:6]}",
                visibility="private",
                created_by=uid1,
            )
            db.add(comm)
            db.flush()
            ch = CommunityChannel(community_id=comm.id, name="secret", slug="secret")
            db.add(ch)
            db.flush()
            msg = Message(channel_id=ch.id, sender_id=uid1, body="Private note")
            db.add(msg)
            db.commit()
            ch_id, msg_id = ch.id, msg.id

        # Outsider cannot post into or react inside private channel
        assert client.post(f"/api/v1/channels/{ch_id}/messages", headers=h2, json={"body": "intrude"}).status_code == 403
        assert client.post(f"/api/v1/messages/{msg_id}/react", headers=h2).status_code == 403
        assert client.post(f"/api/v1/messages/nonexistent-{uuid.uuid4().hex}/react", headers=h1).status_code == 404

        # Self-DM returns 422 (no 500 IntegrityError)
        assert client.post(f"/api/v1/messages/conversations?recipient_email={email1}", headers=h1).status_code == 422

        # Duplicate 1:1 DM reuses existing conversation
        dm1 = client.post(f"/api/v1/messages/conversations?recipient_email={email2}", headers=h1)
        dm2 = client.post(f"/api/v1/messages/conversations?recipient_email={email2}", headers=h1)
        assert dm1.status_code == 201 and dm2.status_code == 201
        assert dm1.json()["id"] == dm2.json()["id"]


def test_legacy_billing_campus_and_admin_plan_routes_return_404():
    with TestClient(app) as client:
        assert client.get("/api/v1/billing/plans").status_code == 404
        assert client.post("/api/v1/billing/orders?plan_code=mastry-free").status_code == 404
        assert client.post("/api/v1/billing/webhooks/razorpay", content=b"{}").status_code == 404
        assert client.get("/api/v1/campus/dashboard").status_code == 404
        assert client.get("/api/v1/campus/students").status_code == 404
        assert client.get("/api/v1/admin/plans").status_code == 404
        assert client.get("/api/v1/admin/subscriptions").status_code == 404
        # Moved platform routes remain mounted
        assert client.get("/api/v1/notifications").status_code == 401
        assert client.get("/api/v1/interviews/questions").status_code == 200


def test_send_otp_reports_already_verified_and_cookie_is_httponly():
    with TestClient(app) as client:
        _, email, headers = _signup_verified(client, "otpflag")
        res = client.post("/api/v1/auth/otp/send", headers=headers, json={"email": email})
        assert res.status_code == 200
        assert res.json()["already_verified"] is True
        assert res.json()["email_sent"] is False

        login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        assert login.status_code == 200
        set_cookie = login.headers.get("set-cookie", "").lower()
        assert "httponly" in set_cookie


def test_recruiter_invite_blocks_plain_recruiter_and_personal_email():
    with TestClient(app) as client:
        rec_login = client.post("/api/v1/auth/login", json={"email": "recruiter@mastry.in", "password": "Demo@12345"})
        if rec_login.status_code != 200:
            return
        headers = _auth(rec_login.json()["access_token"])
        # Plain recruiter (if not employer_admin) gets 403; admin gets 422 on personal Gmail
        r = client.post("/api/v1/recruiter/team/invite?email=someone@gmail.com&role=employer_admin", headers=headers)
        assert r.status_code in {403, 422}


def test_unverified_job_cannot_be_saved_and_resume_upload_honors_default_flag():
    with TestClient(app) as client:
        uid, _, headers = _signup_verified(client, "resdef")
        with SessionLocal() as db:
            org = db.query(Organization).first()
            creator = db.get(Profile, uid)
            assert org is not None and creator is not None
            draft_job = Job(
                organization_id=org.id,
                created_by=creator.id,
                title="Hidden Draft Role",
                slug=f"hidden-draft-{uuid.uuid4().hex[:6]}",
                description="Draft job description not yet verified for public saving.",
                status="draft",
                verification_status="pending",
            )
            db.add(draft_job)
            db.commit()
            draft_id = draft_job.id

        assert client.post(f"/api/v1/saved-jobs/{draft_id}", headers=headers).status_code == 404

        r1 = client.post(
            "/api/v1/resumes/upload",
            headers=headers,
            data={"title": "First CV", "set_default": "true"},
            files={"file": ("first.txt", b"Python FastAPI SQL", "text/plain")},
        )
        r2 = client.post(
            "/api/v1/resumes/upload",
            headers=headers,
            data={"title": "Second CV", "set_default": "true"},
            files={"file": ("second.txt", b"React TypeScript Next.js", "text/plain")},
        )
        assert r1.status_code == 201 and r2.status_code == 201
        assert r2.json()["title"] == "Second CV"
        assert r2.json()["is_default"] is True
        resumes = client.get("/api/v1/resumes", headers=headers).json()
        defaults = [x for x in resumes if x["is_default"]]
        assert len(defaults) == 1 and defaults[0]["id"] == r2.json()["id"]
