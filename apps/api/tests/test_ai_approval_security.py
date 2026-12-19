"""Regression tests for AI application approval security, payload integrity,
cross-user isolation, job verification guards, and eligibility rules."""
from __future__ import annotations

import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-approval-sec-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from ai.tools.career_tools import apply_to_verified_job  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import (  # noqa: E402
    AgentApproval,
    Application,
    AuditLog,
    Job,
    Organization,
    Profile,
    ResumeVersion,
    StudentProfile,
)
from app.services.ai_assistant import (  # noqa: E402
    _resolve_job,
    _t_analyze_resume_ats,
    _t_calculate_job_eligibility,
    _t_get_job_details,
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signup_verified_student(client: TestClient, tag: str) -> tuple[str, dict[str, str]]:
    email = f"sec-{tag}-{uuid.uuid4().hex[:6]}@mastry-test.example"
    resp = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": f"Sec Student {tag}",
            "email": email,
            "password": "StrongPassword!1",
            "account_type": "student",
            "accepted_terms": True,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    headers = _auth(data["access_token"])
    ver = client.post("/api/v1/auth/otp/verify", headers=headers, json={"code": data["development_code"]})
    assert ver.status_code == 200, ver.text
    return data["user"]["id"], headers


def _create_verified_job(suffix: str, *, status: str = "published", verification_status: str = "verified",
                         deadline_at: datetime | None = None, eligibility_rules: dict | None = None) -> str:
    with SessionLocal() as db:
        org = db.query(Organization).first()
        creator = db.query(Profile).first()
        assert org is not None and creator is not None
        job = Job(
            organization_id=org.id,
            created_by=creator.id,
            title=f"Security Test Role {suffix}",
            slug=f"sec-test-role-{suffix}-{uuid.uuid4().hex[:6]}",
            description="Build reliable backend APIs with Python, FastAPI, and PostgreSQL.",
            employment_type="full_time",
            work_mode="remote",
            city="Hyderabad",
            country="India",
            status=status,
            verification_status=verification_status,
            deadline_at=deadline_at,
            eligibility_rules=eligibility_rules or {},
        )
        db.add(job)
        db.commit()
        return job.id


def test_auto_apply_prepares_only_and_never_submits_with_client_boolean():
    with TestClient(app) as client:
        uid, headers = _signup_verified_student(client, "prep")
        job_id = _create_verified_job("prep")

        resp = client.post(
            "/api/v1/agent/auto-apply",
            headers=headers,
            json={"job_id": job_id, "consented": True},
        )
        assert resp.status_code == 201, resp.text
        data = resp.json()
        assert data["status"] == "awaiting_approval"
        assert data["requires_explicit_approval"] is True
        assert data["application_id"] is None
        assert data["payload_hash"] and len(data["payload_hash"]) == 64
        assert data["expires_at"]
        assert data["resume_preview"]

        # Verify ZERO applications exist and resume version stays draft
        assert client.get("/api/v1/applications", headers=headers).json() == []
        with SessionLocal() as db:
            rv = db.get(ResumeVersion, data["resume_version_id"])
            assert rv is not None and rv.approved_by_student is False and rv.status == "draft"
            ap = db.get(AgentApproval, data["approval_id"])
            assert ap is not None and ap.status == "pending"

            # Direct helper call without explicit_approval=True must fail
            user = db.get(Profile, uid)
            assert user is not None
            with pytest.raises(PermissionError):
                apply_to_verified_job(user, ap, db, explicit_approval=False)


def test_explicit_approval_submits_once_and_supports_idempotency():
    with TestClient(app) as client:
        uid, headers = _signup_verified_student(client, "ok")
        job_id = _create_verified_job("ok")

        prep = client.post("/api/v1/agent/auto-apply", headers=headers, json={"job_id": job_id}).json()
        approval_id = prep["approval_id"]
        ph = prep["payload_hash"]
        idem_key = f"idem-{uuid.uuid4().hex}"

        # Wrong payload hash must be rejected
        bad_hash = client.post(
            f"/api/v1/agent/approvals/{approval_id}/approve",
            headers=headers,
            json={"payload_hash": "0" * 64},
        )
        assert bad_hash.status_code == 409
        assert client.get("/api/v1/applications", headers=headers).json() == []

        # Valid approval submits and confirms persisted record
        ok = client.post(
            f"/api/v1/agent/approvals/{approval_id}/approve",
            headers={**headers, "Idempotency-Key": idem_key},
            json={"payload_hash": ph},
        )
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["status"] == "submitted"
        assert body["verified"] is True
        assert body["application_id"]

        # Same Idempotency-Key returns same confirmed application without duplicate
        retry = client.post(
            f"/api/v1/agent/approvals/{approval_id}/approve",
            headers={**headers, "Idempotency-Key": idem_key},
            json={"payload_hash": ph},
        )
        assert retry.status_code == 200
        assert retry.json()["application_id"] == body["application_id"]

        # Reuse without matching idempotency key is rejected as 409
        reuse = client.post(
            f"/api/v1/agent/approvals/{approval_id}/approve",
            headers=headers,
            json={"payload_hash": ph},
        )
        assert reuse.status_code == 409

        with SessionLocal() as db:
            apps = db.query(Application).filter_by(user_id=uid, job_id=job_id).all()
            assert len(apps) == 1
            ap = db.get(AgentApproval, approval_id)
            assert ap is not None and ap.application_id == body["application_id"]
            audit = db.query(AuditLog).filter_by(action="agent_application_submitted", resource_id=body["application_id"]).first()
            assert audit is not None


def test_changed_resume_or_answers_invalidates_approval():
    with TestClient(app) as client:
        _, headers = _signup_verified_student(client, "mut")
        job1 = _create_verified_job("mut1")
        job2 = _create_verified_job("mut2")

        # Case 1: resume markdown edited after preview
        prep1 = client.post("/api/v1/agent/auto-apply", headers=headers, json={"job_id": job1}).json()
        with SessionLocal() as db:
            rv = db.get(ResumeVersion, prep1["resume_version_id"])
            assert rv is not None
            rv.content_markdown = (rv.content_markdown or "") + "\n\nUnreviewed extra claim"
            db.commit()

        r1 = client.post(
            f"/api/v1/agent/approvals/{prep1['approval_id']}/approve",
            headers=headers,
            json={"payload_hash": prep1["payload_hash"]},
        )
        assert r1.status_code == 409
        with SessionLocal() as db:
            ap1 = db.get(AgentApproval, prep1["approval_id"])
            assert ap1 is not None and ap1.status == "invalidated"

        # Case 2: prepared answers edited after preview
        prep2 = client.post("/api/v1/agent/auto-apply", headers=headers, json={"job_id": job2}).json()
        with SessionLocal() as db:
            ap2 = db.get(AgentApproval, prep2["approval_id"])
            assert ap2 is not None
            ap2.prepared_answers = {**(ap2.prepared_answers or {}), "availability": "Changed answer"}
            db.commit()

        r2 = client.post(
            f"/api/v1/agent/approvals/{prep2['approval_id']}/approve",
            headers=headers,
            json={"payload_hash": prep2["payload_hash"]},
        )
        assert r2.status_code == 409
        with SessionLocal() as db:
            ap2 = db.get(AgentApproval, prep2["approval_id"])
            assert ap2 is not None and ap2.status == "invalidated"

        assert client.get("/api/v1/applications", headers=headers).json() == []


def test_expired_rejected_cross_user_and_deadline_guards():
    with TestClient(app) as client:
        _, h_a = _signup_verified_student(client, "userA")
        _, h_b = _signup_verified_student(client, "userB")
        job_exp = _create_verified_job("exp")
        job_rej = _create_verified_job("rej")
        job_dl = _create_verified_job("dl", deadline_at=datetime.now(timezone.utc) + timedelta(hours=1))

        # Expired approval
        p_exp = client.post("/api/v1/agent/auto-apply", headers=h_a, json={"job_id": job_exp}).json()
        with SessionLocal() as db:
            ap = db.get(AgentApproval, p_exp["approval_id"])
            assert ap is not None
            ap.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
            db.commit()
        r_exp = client.post(f"/api/v1/agent/approvals/{p_exp['approval_id']}/approve", headers=h_a, json={"payload_hash": p_exp["payload_hash"]})
        assert r_exp.status_code == 409
        with SessionLocal() as db:
            ap = db.get(AgentApproval, p_exp["approval_id"])
            assert ap is not None and ap.status == "expired"

        # Cross-user access blocked
        p_rej = client.post("/api/v1/agent/auto-apply", headers=h_a, json={"job_id": job_rej}).json()
        cross = client.post(f"/api/v1/agent/approvals/{p_rej['approval_id']}/approve", headers=h_b)
        assert cross.status_code == 404

        # Rejected approval cannot later be submitted
        assert client.post(f"/api/v1/agent/approvals/{p_rej['approval_id']}/reject", headers=h_a).status_code == 200
        assert client.post(f"/api/v1/agent/approvals/{p_rej['approval_id']}/approve", headers=h_a).status_code == 409

        # Job deadline passing after preview blocks submission
        p_dl = client.post("/api/v1/agent/auto-apply", headers=h_a, json={"job_id": job_dl}).json()
        with SessionLocal() as db:
            j = db.get(Job, job_dl)
            assert j is not None
            j.deadline_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()
        r_dl = client.post(f"/api/v1/agent/approvals/{p_dl['approval_id']}/approve", headers=h_a, json={"payload_hash": p_dl["payload_hash"]})
        assert r_dl.status_code == 409


def test_unverified_and_draft_jobs_never_leak_through_ai_tools():
    draft_id = _create_verified_job("draftleak", status="draft", verification_status="pending")
    with SessionLocal() as db:
        draft_job = db.get(Job, draft_id)
        assert draft_job is not None
        student = db.query(Profile).filter_by(email="student@mastry.in").first()
        assert student is not None

        assert _resolve_job(db, draft_job.slug) is None
        assert _resolve_job(db, draft_job.id) is None
        assert "error" in _t_get_job_details(db, student, {"ref": draft_job.slug})
        assert "error" in _t_get_job_details(db, student, {"ref": draft_job.id})
        ats = _t_analyze_resume_ats(db, student, {"job_ref": draft_job.slug})
        assert ats.get("job_slug") != draft_job.slug


def test_eligibility_tool_evaluates_backlogs_and_marks_missing_as_unknown():
    job_id = _create_verified_job("backlog", eligibility_rules={"no_backlogs": True, "min_cgpa": 7.5})
    with SessionLocal() as db:
        # Student with missing CGPA and missing backlog flag
        p = Profile(email=f"elig-{uuid.uuid4().hex[:6]}@mastry-test.example", full_name="Elig Student", password_hash="x", email_verified=True)
        db.add(p)
        db.flush()
        sp = StudentProfile(user_id=p.id, cgpa=None, has_backlogs=None)
        db.add(sp)
        db.commit()

        res_unknown = _t_calculate_job_eligibility(db, p, {"job_ref": job_id})
        assert res_unknown["eligibility_status"] == "unknown_missing_data"
        by_crit = {c["criterion"]: c["status"] for c in res_unknown["mandatory_checks"]}
        assert by_crit["min_cgpa"] == "unknown"
        assert by_crit["backlogs"] == "unknown"

        # Active backlog fails hard eligibility
        sp.cgpa = 9.0
        sp.has_backlogs = True
        db.commit()
        res_fail = _t_calculate_job_eligibility(db, p, {"job_ref": job_id})
        assert res_fail["eligibility_status"] == "ineligible"
        by_crit2 = {c["criterion"]: c["status"] for c in res_fail["mandatory_checks"]}
        assert by_crit2["min_cgpa"] == "pass"
        assert by_crit2["backlogs"] == "fail"
