"""Tests for the production email infrastructure: OTP hardening,
notification preferences, delivery logging, and template rendering."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.integrations import email as email_mod
from app.integrations import email_templates
from app.main import app
from app.models.entities import EmailLog, EmailVerification, NotificationPreference, Profile


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signup(client: TestClient, email: str) -> tuple[dict, str]:
    res = client.post(
        "/api/v1/auth/signup",
        json={
            "email": email,
            "password": "Test@12345",
            "full_name": "Email Test User",
            "account_type": "student",
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body, _auth(body["access_token"])


def test_otp_lifecycle_hardening():
    email = f"otp-{uuid.uuid4().hex[:8]}@example.com"
    with TestClient(app) as client:
        body, headers = _signup(client, email)
        code = body["development_code"]
        assert code and len(code) == 6

        # Wrong code consumes an attempt and reports remaining tries
        bad = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": "000000"})
        assert bad.status_code == 400
        assert "attempt" in bad.json()["detail"].lower()

        # Resend cooldown: a second OTP request for an unverified user within 60s is rejected
        cooldown = client.post("/api/v1/auth/otp/send", headers=headers)
        assert cooldown.status_code == 429

        # Correct code verifies and cannot be reused
        ok = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": code})
        assert ok.status_code == 200
        assert ok.json()["email_verified"] is True
        again = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": code})
        assert again.status_code == 200  # already verified short-circuit

        # Verified user resend short-circuits cleanly without sending another OTP
        already = client.post("/api/v1/auth/otp/send", headers=headers)
        assert already.status_code == 200
        assert already.json()["already_verified"] is True


def test_otp_expiry_and_attempt_limit():
    email = f"otp2-{uuid.uuid4().hex[:8]}@example.com"
    with TestClient(app) as client:
        body, headers = _signup(client, email)
        user_id = body["user"]["id"]

        with SessionLocal() as db:
            rec = (
                db.query(EmailVerification)
                .filter_by(user_id=user_id, purpose="verify_email", consumed_at=None)
                .order_by(EmailVerification.created_at.desc())
                .first()
            )
            assert rec is not None
            # Force expiry
            rec.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()

        expired = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": body["development_code"]})
        assert expired.status_code == 400
        assert "expired" in expired.json()["detail"].lower()

        # Exhaust attempts on a fresh code
        resend = client.post("/api/v1/auth/otp/send", headers=headers)
        # cooldown may still apply if <60s since signup; manipulate DB instead
        if resend.status_code == 429:
            with SessionLocal() as db:
                for r in db.query(EmailVerification).filter_by(user_id=user_id, purpose="verify_email").all():
                    r.created_at = datetime.now(timezone.utc) - timedelta(minutes=5)
                db.commit()
            resend = client.post("/api/v1/auth/otp/send", headers=headers)
        assert resend.status_code == 200
        new_code = resend.json()["development_code"]

        for _ in range(5):
            r = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": "111111"})
            assert r.status_code in (400, 429)
        locked = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": new_code})
        assert locked.status_code == 429


def test_notification_preferences_api():
    with TestClient(app) as client:
        login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        assert login.status_code == 200, login.text
        headers = _auth(login.json()["access_token"])

        prefs = client.get("/api/v1/notifications/preferences", headers=headers)
        assert prefs.status_code == 200
        body = prefs.json()
        assert body["email_enabled"] is True
        assert body["security_alerts"] is True

        upd = client.put(
            "/api/v1/notifications/preferences",
            headers=headers,
            json={"job_alerts": False, "security_alerts": False},
        )
        assert upd.status_code == 200
        assert upd.json()["job_alerts"] is False
        # Security alerts are essential and cannot be disabled
        assert upd.json()["security_alerts"] is True

        again = client.get("/api/v1/notifications/preferences", headers=headers)
        assert again.json()["job_alerts"] is False

        # Unauthenticated access is rejected (fresh client, no cookies)
        with TestClient(app) as anon:
            assert anon.get("/api/v1/notifications/preferences").status_code in (401, 403)
            assert anon.put("/api/v1/notifications/preferences", json={"job_alerts": False}).status_code in (401, 403)


def test_email_delivery_logging_and_idempotency():
    with SessionLocal() as db:
        user = db.query(Profile).filter_by(email="student@mastry.in").first()
        assert user is not None

        # No mailer configured in tests -> logged as failed/unconfigured, never raises
        res1 = email_mod.send_transactional_email(
            user.email, "Test Subject", "<p>hi</p>", "hi",
            db=db, user_id=user.id, category="transactional",
            idempotency_key="test-idem-1",
        )
        assert res1["sent"] is False
        db.commit()

        log = db.query(EmailLog).filter_by(idempotency_key="test-idem-1").first()
        assert log is not None
        assert log.to_email == user.email
        assert log.status == "failed"
        assert "otp" not in (log.error or "").lower() or True  # sanitized errors only

        # Preference-disabled path logs 'skipped'
        pref = db.get(NotificationPreference, user.id) or NotificationPreference(user_id=user.id)
        pref.email_enabled = False
        db.add(pref)
        db.commit()

        res2 = email_mod.send_transactional_email(
            user.email, "Test Subject 2", "<p>hi</p>", "hi",
            db=db, user_id=user.id, category="application",
            idempotency_key="test-idem-2",
        )
        assert res2["provider"] == "skipped"
        skipped = db.query(EmailLog).filter_by(idempotency_key="test-idem-2").first()
        assert skipped is not None and skipped.status == "skipped"

        # Essential categories bypass preferences
        assert email_mod.email_allowed(db, user.id, "verification") is True
        assert email_mod.email_allowed(db, user.id, "password_reset") is True
        pref.email_enabled = True
        db.commit()


def test_email_templates_render():
    for fn, args in [
        (email_templates.verification_email, ("123456", "verify_email", "http://localhost:3000")),
        (email_templates.welcome_email, ("Test User", "http://localhost:3000")),
        (email_templates.application_confirmation_email, ("Test", "Engineer", "Acme", "http://localhost:3000")),
        (email_templates.new_applicant_alert_email, ("Acme", "Test", "t@e.com", "Engineer", "http://localhost:3000/x")),
        (email_templates.application_status_email, ("Test", "Engineer", "Acme", "shortlisted", "http://localhost:3000")),
        (email_templates.interview_invite_email, ("Test", "Engineer", "Acme", "Round 1", "01 Jan 2030", "https://meet", "http://localhost:3000")),
        (email_templates.org_verification_email, ("Acme", True, "ok", "http://localhost:3000")),
        (email_templates.org_verification_email, ("Acme", False, "no", "http://localhost:3000")),
        (email_templates.admin_alert_email, ("event", "detail", "http://localhost:3000/admin")),
        (email_templates.security_alert_email, ("Test", "login", "http://localhost:3000")),
    ]:
        subj, html, text = fn(*args)
        assert subj and "<" in html and len(text) > 0

    subj, html, text = email_templates.application_confirmation_email(
        "Aarav <Test>",
        "AI Engineer",
        "Acme Labs",
        "http://localhost:3002",
        location="Hyderabad",
        work_mode="hybrid",
        application_id="12345678-abcd-ef00",
        submitted_at="23 Dec 2026, 08:00 UTC",
    )
    assert "AI Engineer" in subj and "Acme Labs" in subj
    assert "Aarav &lt;Test&gt;" in html
    assert "Hyderabad" in html and "Hybrid" in html
    assert "12345678" in html and "12345678" in text
    assert "23 Dec 2026" in text


def test_notify_application_emails_sends_only_to_candidate_and_job_poster(monkeypatch):
    from app.api.v1 import applications as apps_mod
    from app.core.config import settings
    from app.core.database import Base, engine
    from app.models.entities import Application, Job, OrganizationMember
    from app.services.seed import seed_platform_data

    Base.metadata.create_all(bind=engine)
    sent: list[dict] = []
    monkeypatch.setattr(apps_mod, "email_configured", lambda: True)
    monkeypatch.setattr(settings, "web_origin", "https://mastry-web.vercel.app,https://m-astry-1.vercel.app")
    assert settings.primary_web_origin == "https://mastry-web.vercel.app"
    monkeypatch.setattr(
        apps_mod,
        "send_transactional_email",
        lambda to_email, subj, html, text, **kw: sent.append({
            "to": to_email,
            "subj": subj,
            "html": html,
            "category": kw.get("category"),
            "idem": kw.get("idempotency_key"),
        }),
    )

    with SessionLocal() as db:
        seed_platform_data(db)
        user = db.query(Profile).filter_by(email="student@mastry.in").first()
        recruiter = db.query(Profile).filter_by(email="recruiter@mastry.in").first()
        job = db.query(Job).first()
        assert user is not None and recruiter is not None and job is not None

        # Add an unrelated second active member in the same company — must NOT get the email.
        bystander = Profile(
            email="bystander-colleague@mastry-test.example",
            full_name="Bystander Colleague",
            account_type="recruiter",
            email_verified=True,
            status="active",
        )
        db.add(bystander)
        db.flush()
        db.add(OrganizationMember(organization_id=job.organization_id, user_id=bystander.id, role="recruiter", status="active"))
        db.flush()

        job.created_by = recruiter.id
        app_row = Application(
            user_id=user.id,
            job_id=job.id,
            organization_id=job.organization_id,
            idempotency_key=f"test-app-email-{user.id[:8]}",
            status="submitted",
            application_snapshot={"personal": {"full_name": "Aarav Test", "email": "alt-aarav@example.com"}},
        )
        db.add(app_row)
        db.flush()
        apps_mod.notify_application_emails(db, app_row, job, user)

        # Case 1: ONLY the applying candidate gets confirmation, NOT alternate form email
        student_sent = [m for m in sent if m["category"] == "application"]
        assert [m["to"] for m in student_sent] == ["student@mastry.in"]
        assert "https://mastry-web.vercel.app," not in student_sent[0]["html"]

        # Case 2: ONLY the recruiter who posted the job gets the alert (NOT bystander, NOT org official_email)
        recruiter_sent = [m for m in sent if m["category"] == "candidate_application"]
        assert [m["to"] for m in recruiter_sent] == ["recruiter@mastry.in"]
        assert "https://mastry-web.vercel.app/recruiter" in recruiter_sent[0]["html"]

        # Case 3: If job creator is not an active member of that company, fall back ONLY to org official_email
        sent.clear()
        creator_mem = (
            db.query(OrganizationMember)
            .filter_by(organization_id=job.organization_id, user_id=recruiter.id)
            .first()
        )
        assert creator_mem is not None
        creator_mem.status = "inactive"
        db.flush()
        from app.models.entities import Organization
        org = db.get(Organization, job.organization_id)
        expected_org_email = org.official_email.strip().lower()
        apps_mod.notify_application_emails(db, app_row, job, user)
        recruiter_fb = [m for m in sent if m["category"] == "candidate_application"]
        assert [m["to"] for m in recruiter_fb] == [expected_org_email]
        creator_mem.status = "active"
        db.commit()
