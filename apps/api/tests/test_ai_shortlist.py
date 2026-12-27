"""Tests for HR AI Resume Shortlisting (`POST /api/v1/recruiter/jobs/{job_id}/ai-shortlist`)."""
from __future__ import annotations

import uuid
from decimal import Decimal

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.entities import (
    Application,
    ApplicationEvent,
    Notification,
    Profile,
    Resume,
    ResumeVersion,
    StudentProfile,
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_ai_shortlist_ranking_eligibility_preview_and_apply():
    with TestClient(app) as client:
        rec_login = client.post(
            "/api/v1/auth/login",
            json={"email": "recruiter@mastry.in", "password": "Demo@12345"},
        )
        assert rec_login.status_code == 200, rec_login.text
        rec_h = _auth(rec_login.json()["access_token"])

        # Create a dedicated job with required skills and mandatory min_cgpa eligibility
        job_res = client.post(
            "/api/v1/recruiter/jobs",
            headers=rec_h,
            json={
                "title": f"Backend AI Shortlist Test {uuid.uuid4().hex[:6]}",
                "description": (
                    "Build scalable backend services using Python, FastAPI, PostgreSQL, Docker, "
                    "and REST APIs with automated tests and clean architecture."
                ),
                "employment_type": "full_time",
                "work_mode": "hybrid",
                "city": "Bengaluru",
                "required_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                "eligibility_rules": {"min_cgpa": 7.5},
                "publish_immediately": True,
            },
        )
        assert job_res.status_code == 201, job_res.text
        job_id = job_res.json()["id"]

        org_id = client.get("/api/v1/recruiter/dashboard", headers=rec_h).json()["organization"]["id"]

        # Seed 3 distinct candidates directly in the test DB:
        # 1. Strong match + eligible CGPA (submitted) -> should qualify & be shortlisted
        # 2. High keywords BUT below min_cgpa (under_review) -> ineligible, must NOT be auto-shortlisted
        # 3. Weak match + eligible CGPA (submitted) -> low score, must remain submitted (never auto-rejected)
        suffix = uuid.uuid4().hex[:8]
        with SessionLocal() as db:
            c_strong = Profile(
                email=f"strong-{suffix}@example.com",
                full_name="Strong Match Candidate",
                password_hash="not-used",
                email_verified=True,
                status="active",
            )
            c_inelig = Profile(
                email=f"inelig-{suffix}@example.com",
                full_name="Ineligible High-KW Candidate",
                password_hash="not-used",
                email_verified=True,
                status="active",
            )
            c_weak = Profile(
                email=f"weak-{suffix}@example.com",
                full_name="Weak Match Candidate",
                password_hash="not-used",
                email_verified=True,
                status="active",
            )
            db.add_all([c_strong, c_inelig, c_weak])
            db.flush()

            db.add_all([
                StudentProfile(user_id=c_strong.id, cgpa=Decimal("8.8"), graduation_year=2026),
                StudentProfile(user_id=c_inelig.id, cgpa=Decimal("6.4"), graduation_year=2026),
                StudentProfile(user_id=c_weak.id, cgpa=Decimal("8.2"), graduation_year=2026),
            ])

            r_strong = Resume(user_id=c_strong.id, title="Strong Master", file_name="strong.pdf", file_type="application/pdf", storage_path="/tmp/strong.pdf")
            r_inelig = Resume(user_id=c_inelig.id, title="Ineligible Master", file_name="inelig.pdf", file_type="application/pdf", storage_path="/tmp/inelig.pdf")
            r_weak = Resume(user_id=c_weak.id, title="Weak Master", file_name="weak.pdf", file_type="application/pdf", storage_path="/tmp/weak.pdf")
            db.add_all([r_strong, r_inelig, r_weak])
            db.flush()

            rv_strong = ResumeVersion(
                user_id=c_strong.id,
                resume_id=r_strong.id,
                job_id=job_id,
                title="Strong Tailored",
                content_markdown=(
                    "Summary\nBackend engineer.\nEducation\nB.Tech CSE CGPA 8.8.\n"
                    "Skills\nPython, FastAPI, PostgreSQL, Docker, Kubernetes, REST APIs, Redis.\n"
                    "Experience\nBuilt scalable backend services with automated tests and clean architecture.\n"
                    "Projects\nDeployed FastAPI and PostgreSQL microservices on Docker with Kubernetes."
                ),
                ats_score=92,
            )
            rv_inelig = ResumeVersion(
                user_id=c_inelig.id,
                resume_id=r_inelig.id,
                job_id=job_id,
                title="Ineligible Tailored",
                content_markdown=(
                    "Summary\nBackend engineer.\nEducation\nB.Tech CSE CGPA 6.4.\n"
                    "Skills\nPython, FastAPI, PostgreSQL, Docker, Kubernetes, REST APIs.\n"
                    "Experience\nBuilt scalable backend services with automated tests and clean architecture.\n"
                    "Projects\nFastAPI PostgreSQL Docker Kubernetes service."
                ),
                ats_score=90,
            )
            rv_weak = ResumeVersion(
                user_id=c_weak.id,
                resume_id=r_weak.id,
                job_id=job_id,
                title="Weak Resume",
                content_markdown="Summary\nGraphic designer skilled in Photoshop and Illustrator.",
                ats_score=25,
            )
            db.add_all([rv_strong, rv_inelig, rv_weak])
            db.flush()

            app_strong = Application(
                job_id=job_id,
                organization_id=org_id,
                user_id=c_strong.id,
                resume_version_id=rv_strong.id,
                idempotency_key=f"strong-{suffix}",
                status="submitted",
            )
            app_inelig = Application(
                job_id=job_id,
                organization_id=org_id,
                user_id=c_inelig.id,
                resume_version_id=rv_inelig.id,
                idempotency_key=f"inelig-{suffix}",
                status="under_review",
            )
            app_weak = Application(
                job_id=job_id,
                organization_id=org_id,
                user_id=c_weak.id,
                resume_version_id=rv_weak.id,
                idempotency_key=f"weak-{suffix}",
                status="submitted",
            )
            db.add_all([app_strong, app_inelig, app_weak])
            db.commit()
            ids = {
                "strong": app_strong.id,
                "inelig": app_inelig.id,
                "weak": app_weak.id,
                "strong_uid": c_strong.id,
            }

        # 1. Preview mode must rank accurately, blend custom keywords, separate eligibility, and NOT mutate statuses
        preview = client.post(
            f"/api/v1/recruiter/jobs/{job_id}/ai-shortlist",
            headers=rec_h,
            json={"min_ats_score": 65, "keywords": ["Kubernetes", "Redis"], "apply_shortlist": False},
        )
        assert preview.status_code == 200, preview.text
        pdata = preview.json()
        assert pdata["total_applicants"] == 3
        assert pdata["qualifying_count"] == 1
        assert pdata["newly_shortlisted"] == 0
        assert pdata["candidates"][0]["application_id"] == ids["strong"]
        assert pdata["candidates"][0]["qualifies"] is True
        assert "Kubernetes" in pdata["candidates"][0]["matched_keywords"]

        by_id = {c["application_id"]: c for c in pdata["candidates"]}
        assert by_id[ids["inelig"]]["eligibility_passed"] is False
        assert by_id[ids["inelig"]]["qualifies"] is False
        assert by_id[ids["weak"]]["qualifies"] is False
        assert by_id[ids["strong"]]["status"] == "submitted"

        # 2. Apply mode must shortlist qualifying only and NEVER auto-reject anyone
        applied = client.post(
            f"/api/v1/recruiter/jobs/{job_id}/ai-shortlist",
            headers=rec_h,
            json={"min_ats_score": 65, "keywords": ["Kubernetes", "Redis"], "apply_shortlist": True},
        )
        assert applied.status_code == 200, applied.text
        adata = applied.json()
        assert adata["newly_shortlisted"] == 1

        with SessionLocal() as db:
            assert db.get(Application, ids["strong"]).status == "shortlisted"
            assert db.get(Application, ids["inelig"]).status == "under_review"
            assert db.get(Application, ids["weak"]).status == "submitted"
            ev = db.query(ApplicationEvent).filter_by(application_id=ids["strong"], new_status="shortlisted").first()
            assert ev is not None
            notif = db.query(Notification).filter_by(user_id=ids["strong_uid"], kind="application").first()
            assert notif is not None
