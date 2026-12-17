"""Comprehensive integration tests for the MAstry™ backend & LangGraph Career Agent."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-v2-test-{os.getpid()}.db"
os.environ["APP_ENV"] = "development"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ["JWT_SECRET"] = "test-secret-for-mastry-platform-32-chars-minimum"
os.environ["DEMO_SEED"] = "true"
os.environ["UPLOAD_DIR"] = str(Path(tempfile.gettempdir()) / f"mastry-v2-uploads-{os.getpid()}")
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_public_endpoints_and_demo_seed():
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        stats = client.get("/api/v1/stats/public").json()
        assert stats["verified_jobs"] >= 4

        jobs = client.get("/api/v1/jobs").json()["items"]
        assert len(jobs) >= 4
        detail = client.get(f"/api/v1/jobs/{jobs[0]['slug']}")
        assert detail.status_code == 200
        assert client.get("/api/v1/opportunities").status_code == 200
        assert len(client.get("/api/v1/billing/plans").json()) == 4


def test_student_langgraph_career_agent_and_application_passport():
    with TestClient(app) as client:
        login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        assert login.status_code == 200
        headers = _auth(login.json()["access_token"])

        resumes = client.get("/api/v1/resumes", headers=headers).json()
        assert any(r["is_default"] for r in resumes)

        run_res = client.post(
            "/api/v1/agent/runs",
            headers=headers,
            json={"prompt": "Find 3 AI Engineer internships in Hyderabad, tailor my default resume and prepare applications."},
        )
        assert run_res.status_code == 201
        run = run_res.json()
        assert run["status"] == "awaiting_approval"
        assert len(run["approvals"]) >= 1
        assert len(run["tool_executions"]) >= 4

        approval = run["approvals"][0]
        assert approval["resume_preview"]

        approved = client.post(
            f"/api/v1/agent/approvals/{approval['approval_id']}/approve",
            headers={**headers, "Idempotency-Key": f"agent-approve-{os.getpid()}"},
        )
        assert approved.status_code == 200
        app_id = approved.json()["application_id"]

        passport = client.get(f"/api/v1/applications/{app_id}", headers=headers)
        assert passport.status_code == 200
        assert passport.json()["events"][0]["event_type"] == "application_submitted"


def test_employer_verification_admin_moderation_and_campus_privacy():
    with TestClient(app) as client:
        rec = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Meera Recruiter",
                "email": f"hr-{os.getpid()}@acme-demo.example",
                "password": "StrongPassword!1",
                "account_type": "recruiter",
                "accepted_terms": True,
                "organization_name": f"Acme AI {os.getpid()}",
                "organization_website": "https://acme-demo.example",
            },
        )
        assert rec.status_code == 201
        rec_headers = _auth(rec.json()["access_token"])
        assert client.post("/api/v1/auth/otp/verify", headers=rec_headers, json={"code": rec.json()["development_code"]}).status_code == 200

        # Pending employer can onboard, update company info, submit verification, and open dashboard without 403
        assert client.get("/api/v1/recruiter/company", headers=rec_headers).status_code == 200
        assert client.put("/api/v1/recruiter/company", headers=rec_headers, json={"city": "Hyderabad"}).status_code == 200
        assert client.post(
            "/api/v1/recruiter/company/verification",
            headers=rec_headers,
            json={"registration_ref": "CIN-U72900TG2026PTC0001", "document_notes": "Official corporate proof"},
        ).status_code == 201
        dash = client.get("/api/v1/recruiter/dashboard", headers=rec_headers)
        assert dash.status_code == 200 and dash.json()["pending_verification"] is True
        assert client.get("/api/v1/recruiter/jobs", headers=rec_headers).status_code == 200

        # Pending employer cannot create jobs yet
        blocked = client.post(
            "/api/v1/recruiter/jobs",
            headers=rec_headers,
            json={"title": "ML Intern", "description": "Build ML pipelines and evaluate models in production."},
        )
        assert blocked.status_code == 403

        admin_login = client.post("/api/v1/auth/login", json={"email": "admin@mastry.in", "password": "Demo@12345"})
        admin_headers = _auth(admin_login.json()["access_token"])
        orgs = client.get("/api/v1/admin/organizations", headers=admin_headers).json()
        target_org = next(o for o in orgs if f"Acme AI {os.getpid()}" in o["name"])

        assert client.post(
            f"/api/v1/admin/organizations/{target_org['id']}/decision",
            headers=admin_headers,
            json={"decision": "approve", "note": "Verified."},
        ).status_code == 200

        created = client.post(
            "/api/v1/recruiter/jobs",
            headers=rec_headers,
            json={
                "title": "Verified Backend Engineer",
                "description": "Design FastAPI endpoints, PostgreSQL schemas, and CI pipelines.",
                "required_skills": ["Python", "FastAPI", "PostgreSQL"],
                "city": "Hyderabad",
            },
        )
        assert created.status_code == 201
        job_id = created.json()["id"]

        assert client.post(
            f"/api/v1/admin/jobs/{job_id}/decision",
            headers=admin_headers,
            json={"decision": "approve", "note": "Approved."},
        ).status_code == 200

        tpo_login = client.post("/api/v1/auth/login", json={"email": "tpo@mastry.in", "password": "Demo@12345"})
        tpo_headers = _auth(tpo_login.json()["access_token"])
        assert client.get("/api/v1/campus/dashboard", headers=tpo_headers).status_code == 200


def test_community_billing_and_interviews():
    with TestClient(app) as client:
        headers = _auth(client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"}).json()["access_token"])
        comms = client.get("/api/v1/communities", headers=headers).json()
        assert len(comms) >= 1
        ch_id = comms[0]["channels"][0]["id"]
        assert client.post(f"/api/v1/channels/{ch_id}/messages", headers=headers, json={"body": "Hello MAstry!"}).status_code == 201

        # Unconfigured paid Razorpay checkout fails closed (503) instead of faking an order
        unconfigured = client.post("/api/v1/billing/orders?plan_code=mastry-pro", headers=headers)
        assert unconfigured.status_code == 503
        # Free plan activates directly without payment gateway
        free_sub = client.post("/api/v1/billing/orders?plan_code=mastry-free", headers=headers)
        assert free_sub.status_code == 201
        assert free_sub.json()["amount_inr"] == 0

        iv = client.post(
            "/api/v1/interviews/sessions",
            headers=headers,
            json={"target_role": "AI Engineer", "question": "Explain RAG evaluation", "answer": "I built and tested a retrieval pipeline using precision metrics and reduced hallucinations."},
        )
        assert iv.status_code == 201


def test_recruiter_campus_consent_and_admin_governance():
    with TestClient(app) as client:
        rec_headers = _auth(client.post("/api/v1/auth/login", json={"email": "recruiter@mastry.in", "password": "Demo@12345"}).json()["access_token"])
        jobs = client.get("/api/v1/recruiter/jobs", headers=rec_headers).json()
        assert len(jobs) >= 1
        job_id = jobs[0]["id"]
        assert client.get(f"/api/v1/recruiter/jobs/{job_id}", headers=rec_headers).status_code == 200
        assert client.get("/api/v1/recruiter/analytics", headers=rec_headers).status_code == 200
        assert client.get("/api/v1/recruiter/interviews", headers=rec_headers).status_code == 200

        # Register fresh student to verify unconsented campus privacy block -> consent grant -> revoke
        new_stu_email = f"campus-stu-{os.getpid()}@mastry-demo.example"
        s_res = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Priya Campus Student",
                "email": new_stu_email,
                "password": "StrongPassword!1",
                "account_type": "student",
                "accepted_terms": True,
            },
        )
        assert s_res.status_code == 201
        stu_headers = _auth(s_res.json()["access_token"])

        tpo_headers = _auth(client.post("/api/v1/auth/login", json={"email": "tpo@mastry.in", "password": "Demo@12345"}).json()["access_token"])
        inv = client.post(f"/api/v1/campus/students/invite?email={new_stu_email}&student_roll=CS2027-99", headers=tpo_headers)
        assert inv.status_code == 201
        inv_id = inv.json()["id"]

        # Before consent, private details must remain hidden
        pre = client.get(f"/api/v1/campus/students/{inv_id}", headers=tpo_headers).json()
        assert pre["consent_granted"] is False
        assert pre["full_name"] == "Pending student consent"

        assert len(client.get("/api/v1/campus/invitations", headers=stu_headers).json()) >= 1
        assert client.post(f"/api/v1/campus/invitations/{inv_id}/respond?decision=accept", headers=stu_headers).status_code == 200

        post = client.get(f"/api/v1/campus/students/{inv_id}", headers=tpo_headers).json()
        assert post["consent_granted"] is True
        assert client.get("/api/v1/campus/reports", headers=tpo_headers).status_code == 200

        # Student can revoke consent anytime under DPDP
        assert client.post(f"/api/v1/campus/invitations/{inv_id}/respond?decision=revoke", headers=stu_headers).status_code == 200
        revoked = client.get(f"/api/v1/campus/students/{inv_id}", headers=tpo_headers).json()
        assert revoked["consent_granted"] is False

        # Moderation report + admin resolution + governance endpoints
        rep = client.post(f"/api/v1/communities/report?target_type=job&target_id={job_id}&reason=test_flag", headers=stu_headers)
        assert rep.status_code == 201
        admin_headers = _auth(client.post("/api/v1/auth/login", json={"email": "admin@mastry.in", "password": "Demo@12345"}).json()["access_token"])
        assert client.post(f"/api/v1/admin/reports/{rep.json()['id']}/resolve", headers=admin_headers, json={"status": "resolved", "note": "Verified"}).status_code == 200
        assert client.get("/api/v1/admin/communities", headers=admin_headers).status_code == 200
        assert client.get("/api/v1/admin/subscriptions", headers=admin_headers).status_code == 200


def test_student_profile_update_is_persisted_and_read_back():
    """Regression: the profile editor must persist profile, student, and skills fields."""
    with TestClient(app) as client:
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "student@mastry.in", "password": "Demo@12345"},
        )
        assert login.status_code == 200
        headers = _auth(login.json()["access_token"])

        payload = {
            "full_name": f"Profile Save QA {os.getpid()}",
            "phone": "+919876543210",
            "college_name": "MAstry QA Institute",
            "headline": "Backend persistence regression test",
            "bio": "Profile save test record.",
            "degree": "B.Tech",
            "branch": "Computer Science",
            "current_year": "Final Year",
            "graduation_year": 2027,
            "cgpa": 8.4,
            "preferred_roles": ["AI Engineer", "Backend Engineer"],
            "preferred_locations": ["Hyderabad", "Remote"],
            "work_arrangement": "hybrid",
            "experience_months": 6,
            "visibility": "public",
            "onboarding_completed": True,
            "onboarding_step": 4,
            "social_links": {"github": "https://github.com/example"},
            "skills": ["Python", "FastAPI", "PostgreSQL"],
        }

        saved = client.put("/api/v1/profiles/me", headers=headers, json=payload)
        assert saved.status_code == 200, saved.text
        assert saved.json()["full_name"] == payload["full_name"]

        reloaded = client.get("/api/v1/profiles/me", headers=headers)
        assert reloaded.status_code == 200, reloaded.text
        data = reloaded.json()
        for key in (
            "full_name", "phone", "college_name", "headline", "bio", "degree",
            "branch", "current_year", "graduation_year", "preferred_roles",
            "preferred_locations", "work_arrangement", "experience_months",
            "visibility", "onboarding_completed", "onboarding_step", "social_links",
        ):
            assert data[key] == payload[key], f"{key} was not persisted"
        assert set(data["skills"]) == set(payload["skills"])


def test_backend_reuses_memberships_created_by_postgres_owner_triggers():
    """Simulate the live DB owner triggers and ensure API writes do not duplicate rows."""
    from sqlalchemy import event
    from fastapi.testclient import TestClient
    from app.core.database import SessionLocal
    from app.models.entities import (
        Community,
        CommunityMember,
        Organization,
        OrganizationMember,
    )

    def create_org_owner(_mapper, connection, target):
        connection.execute(
            OrganizationMember.__table__.insert().values(
                organization_id=target.id,
                user_id=target.created_by,
                role="owner",
                status="active",
            )
        )

    def create_community_owner(_mapper, connection, target):
        connection.execute(
            CommunityMember.__table__.insert().values(
                community_id=target.id,
                user_id=target.created_by,
                role_name="owner",
            )
        )

    event.listen(Organization, "after_insert", create_org_owner)
    event.listen(Community, "after_insert", create_community_owner)
    try:
        with TestClient(app) as client:
            email = f"org-trigger-{os.getpid()}@mastry-corp.example"
            signup = client.post(
                "/api/v1/auth/signup",
                json={
                    "full_name": "Trigger QA Recruiter",
                    "email": email,
                    "password": "StrongPassword!1",
                    "account_type": "employer",
                    "accepted_terms": True,
                    "organization_name": "MAstry Trigger QA",
                },
            )
            assert signup.status_code == 201, signup.text
            token = signup.json()["access_token"]
            headers = _auth(token)
            user_id = signup.json()["user"]["id"]

            with SessionLocal() as db:
                org = db.query(Organization).filter_by(created_by=user_id).order_by(Organization.created_at.desc()).first()
                assert org is not None
                org_memberships = db.query(OrganizationMember).filter_by(
                    organization_id=org.id,
                    user_id=user_id,
                ).all()
                assert len(org_memberships) == 1
                assert org_memberships[0].role == "employer_admin"
                assert org_memberships[0].status == "pending"

            created = client.post(
                "/api/v1/communities",
                headers=headers,
                json={
                    "name": f"Trigger QA Community {os.getpid()}",
                    "description": "Database trigger idempotency test.",
                    "category": "Technology",
                    "visibility": "public",
                },
            )
            assert created.status_code == 201, created.text
            with SessionLocal() as db:
                comm = db.query(Community).filter_by(id=created.json()["id"]).one()
                members = db.query(CommunityMember).filter_by(
                    community_id=comm.id,
                    user_id=user_id,
                ).all()
                assert len(members) == 1
                assert members[0].role_name == "owner"
    finally:
        event.remove(Organization, "after_insert", create_org_owner)
        event.remove(Community, "after_insert", create_community_owner)
