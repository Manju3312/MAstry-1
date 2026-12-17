"""Security & RBAC verification tests across MAstry's 5-role workflow."""
from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-v2-test-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_TEST_DB.as_posix()}")
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ.setdefault("DEMO_SEED", "true")
os.environ.setdefault("UPLOAD_DIR", str(Path(tempfile.gettempdir()) / f"mastry-v2-uploads-{os.getpid()}"))
os.environ.setdefault("ENABLE_BACKGROUND_REMINDERS", "false")

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_signup_never_auto_grants_elevated_roles_and_blocks_escalation():
    uniq = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Recruiter Applicant",
                "email": f"hr-{uniq}@acmecorp.in",
                "password": "Password123!",
                "account_type": "recruiter",
                "organization_name": f"Acme Talent {uniq}",
                "accepted_terms": True,
            },
        )
        assert signup.status_code == 201, signup.text
        data = signup.json()
        user = data["user"]
        # Critical security rule: every signup initially starts as student only
        assert user["account_type"] == "student"
        assert user["active_roles"] == ["student"]
        assert any(r["requested_role"] == "recruiter" and r["status"] == "pending" for r in user["pending_role_requests"])

        headers = _auth(data["access_token"])
        # Pending recruiter still lacks active permissions to post jobs or access campus/admin portals
        assert (
            client.post(
                "/api/v1/recruiter/jobs",
                headers=headers,
                json={"title": "Unapproved Post", "description": "Should be blocked while pending approval."},
            ).status_code
            == 403
        )
        assert client.get("/api/v1/campus/dashboard", headers=headers).status_code == 403
        assert client.get("/api/v1/admin/overview", headers=headers).status_code == 403
        assert client.get("/api/v1/admin/role-requests", headers=headers).status_code == 403

        # User cannot escalate themselves to admin via /roles/requests
        esc = client.post("/api/v1/roles/requests", headers=headers, json={"requested_role": "admin"})
        assert esc.status_code == 422

        # Pure Student signup cannot access any recruiter/campus/admin routes
        stu_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Plain Student",
                "email": f"plain-{uniq}@gmail.com",
                "password": "Password123!",
                "account_type": "student",
                "accepted_terms": True,
            },
        )
        assert stu_signup.status_code == 201
        stu_headers = _auth(stu_signup.json()["access_token"])
        assert client.get("/api/v1/recruiter/jobs", headers=stu_headers).status_code == 403
        assert client.get("/api/v1/recruiter/dashboard", headers=stu_headers).status_code == 403
        assert client.get("/api/v1/campus/dashboard", headers=stu_headers).status_code == 403
        assert client.get("/api/v1/admin/overview", headers=stu_headers).status_code == 403


def test_student_verification_independent_from_email_verification():
    uniq = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Aarav Student",
                "email": f"aarav-{uniq}@gmail.com",
                "password": "Password123!",
                "account_type": "student",
                "accepted_terms": True,
            },
        )
        assert signup.status_code == 201
        stu_headers = _auth(signup.json()["access_token"])

        status_before = client.get("/api/v1/verification/profile/status", headers=stu_headers).json()
        assert status_before["student_verified"] is False

        # Submit verification with PDF attachment (falls back to local private dir in dev when Supabase isn't wired)
        sub = client.post(
            "/api/v1/verification/profile",
            headers=stu_headers,
            data={"verification_kind": "student_status", "verification_method": "student_id_document"},
            files={"evidence": ("student_id.pdf", b"%PDF-1.4\n%test-id\n", "application/pdf")},
        )
        assert sub.status_code == 201, sub.text
        ver_id = sub.json()["id"]

        # Still not student_verified until Super Admin explicitly approves
        status_pending = client.get("/api/v1/verification/profile/status", headers=stu_headers).json()
        assert status_pending["student_verified"] is False
        assert status_pending["status"] == "pending"

        # Student cannot approve their own verification
        assert (
            client.post(
                f"/api/v1/admin/profile-verifications/{ver_id}/approve",
                headers=stu_headers,
                json={"decision": "approve", "note": "self-approve attempt"},
            ).status_code
            == 403
        )

        # Super Admin approves
        admin_login = client.post("/api/v1/auth/login", json={"email": "admin@mastry.in", "password": "Demo@12345"})
        assert admin_login.status_code == 200
        admin_headers = _auth(admin_login.json()["access_token"])

        approved = client.post(
            f"/api/v1/admin/profile-verifications/{ver_id}/approve",
            headers=admin_headers,
            json={"decision": "approve", "note": "Valid university ID card verified"},
        )
        assert approved.status_code == 200
        assert approved.json()["status"] == "verified"

        status_after = client.get("/api/v1/verification/profile/status", headers=stu_headers).json()
        assert status_after["student_verified"] is True
        assert "Student Verified" in status_after["badges"]


def test_role_approval_company_verification_and_job_approval_chain():
    uniq = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        # 1. User signs up requesting Company Admin (`employer`)
        co_email = f"founder-{uniq}@novatech{uniq}.in"
        signup = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Neha Founder",
                "email": co_email,
                "password": "Password123!",
                "account_type": "employer",
                "organization_name": f"NovaTech {uniq}",
                "organization_website": f"https://novatech{uniq}.in",
                "accepted_terms": True,
            },
        )
        assert signup.status_code == 201, signup.text
        co_headers = _auth(signup.json()["access_token"])
        pending_req_id = signup.json()["user"]["pending_role_requests"][0]["id"]

        # 2. Super Admin reviews & approves the employer_admin role request
        admin_login = client.post("/api/v1/auth/login", json={"email": "admin@mastry.in", "password": "Demo@12345"})
        admin_headers = _auth(admin_login.json()["access_token"])

        role_ok = client.post(
            f"/api/v1/admin/role-requests/{pending_req_id}/approve",
            headers=admin_headers,
            json={"decision": "approve", "note": "Corporate domain confirmed"},
        )
        assert role_ok.status_code == 200, role_ok.text

        # Refresh /users/me reflects active employer_admin role
        me = client.get("/api/v1/users/me", headers=co_headers).json()
        assert "employer_admin" in me["active_roles"]

        # 3. Organization exists in pending verification status; cannot create jobs before verification
        orgs = client.get("/api/v1/organizations/me", headers=co_headers).json()
        assert len(orgs) >= 1
        org_id = orgs[0]["id"]
        assert orgs[0]["verification_status"] == "pending"

        blocked_job = client.post(
            "/api/v1/recruiter/jobs",
            headers=co_headers,
            json={
                "title": "AI Platform Intern",
                "description": "Build production AI evaluation pipelines.",
                "employment_type": "internship",
                "work_mode": "hybrid",
                "city": "Hyderabad",
                "required_skills": ["Python", "FastAPI"],
            },
        )
        assert blocked_job.status_code == 403

        # 4. Submit org verification evidence & have Super Admin approve the company
        ov_sub = client.post(
            f"/api/v1/organizations/{org_id}/verification",
            headers=co_headers,
            data={"registration_ref": f"CIN-{uniq}", "document_notes": "MCA incorporation certificate"},
            files={"evidence": ("incorporation.pdf", b"%PDF-1.4\n%cert\n", "application/pdf")},
        )
        assert ov_sub.status_code == 201, ov_sub.text
        ov_id = ov_sub.json()["id"]

        # Company Admin cannot verify their own organization
        assert (
            client.post(
                f"/api/v1/admin/organization-verifications/{ov_id}/approve",
                headers=co_headers,
                json={"decision": "approve", "note": "self-verify"},
            ).status_code
            == 403
        )

        ov_approve = client.post(
            f"/api/v1/admin/organization-verifications/{ov_id}/approve",
            headers=admin_headers,
            json={"decision": "approve", "note": "Verified CIN & corporate mail"},
        )
        assert ov_approve.status_code == 200
        assert ov_approve.json()["organization_status"] == "verified"

        # Verify official email OTP so recruiter/admin is email-verified as well as org-verified
        assert client.post("/api/v1/auth/otp/verify", headers=co_headers, json={"code": signup.json()["development_code"]}).status_code == 200

        # 5. Verified Company Admin creates job & submits verification; Super Admin approves job
        job_res = client.post(
            "/api/v1/recruiter/jobs",
            headers=co_headers,
            json={
                "title": "AI Platform Intern",
                "description": "Build production AI evaluation pipelines.",
                "employment_type": "internship",
                "work_mode": "hybrid",
                "city": "Hyderabad",
                "required_skills": ["Python", "FastAPI"],
                "submit_for_review": True,
            },
        )
        assert job_res.status_code == 201, job_res.text
        job_id = job_res.json()["id"]

        jv_sub = client.post(
            f"/api/v1/recruiter/jobs/{job_id}/submit-verification",
            headers=co_headers,
            data={"verification_method": "domain_match", "note": "Verified requisition #402"},
        )
        assert jv_sub.status_code == 201, jv_sub.text
        jv_id = jv_sub.json()["id"]

        # Company Admin cannot approve their own job
        assert (
            client.post(
                f"/api/v1/admin/job-verifications/{jv_id}/approve",
                headers=co_headers,
                json={"decision": "approve", "note": "self-approve"},
            ).status_code
            == 403
        )

        # Super Admin approves job
        jv_approve = client.post(
            f"/api/v1/admin/job-verifications/{jv_id}/approve",
            headers=admin_headers,
            json={"decision": "approve", "note": "Legitimate internship requisition"},
        )
        assert jv_approve.status_code == 200
        assert jv_approve.json()["status"] == "verified"
        assert jv_approve.json()["job_status"] == "published"

        # 6. Company Admin can invite recruiter teammate & suspend/reactivate membership
        rec_email = f"recruiter-mate-{uniq}@novatech{uniq}.in"
        mate_signup = client.post(
            "/api/v1/auth/signup",
            json={
                "full_name": "Kiran Recruiter",
                "email": rec_email,
                "password": "Password123!",
                "account_type": "student",
                "accepted_terms": True,
            },
        )
        assert mate_signup.status_code == 201
        inv = client.post(
            f"/api/v1/organizations/{org_id}/members/invite",
            headers=co_headers,
            json={"email": rec_email, "role": "recruiter"},
        )
        assert inv.status_code == 201, inv.text
        mem_id = inv.json()["id"]
        susp = client.patch(
            f"/api/v1/organizations/{org_id}/members/{mem_id}",
            headers=co_headers,
            json={"status": "suspended"},
        )
        assert susp.status_code == 200
        assert susp.json()["status"] == "suspended"
