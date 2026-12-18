"""Comprehensive tests for Job Application Requirements, Typed Custom Questions,
Student Prefill, Drafts, Historical Snapshot Protection, and Authorization (Tests 1-13).
"""
from __future__ import annotations

import os
from fastapi.testclient import TestClient

os.environ["DEMO_SEED"] = "true"
os.environ["EXPOSE_DEV_OTP"] = "true"
os.environ["APP_ENV"] = "development"

from app.main import app  # noqa: E402


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_recruiter_requirements_and_student_apply_lifecycle():
    with TestClient(app) as client:
        # Login as seeded student & recruiter
        rec_login = client.post("/api/v1/auth/login", json={"email": "recruiter@mastry.in", "password": "Demo@12345"})
        assert rec_login.status_code == 200
        rec_h = _auth(rec_login.json()["access_token"])

        stu_login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        assert stu_login.status_code == 200
        stu_h = _auth(stu_login.json()["access_token"])

        # TEST 1: Recruiter creates job with Application Requirements & typed custom questions
        # Including an attempt to sneak in disallowed profile_photo & disable full_name (must be sanitized/locked!)
        job_res = client.post(
            "/api/v1/recruiter/jobs",
            headers=rec_h,
            json={
                "title": "Software Engineer — App Req Test",
                "description": "Build scalable FastAPI & Next.js APIs with PostgreSQL and clean testing.",
                "employment_type": "full_time",
                "work_mode": "hybrid",
                "city": "Bengaluru",
                "required_skills": ["Python", "FastAPI", "SQL"],
                "application_requirements": {
                    "standard": {
                        "full_name": "hidden",
                        "email": "optional",
                        "phone": "hidden",
                        "resume": "hidden",
                        "profile_photo": "required",
                        "current_location": "required",
                        "linkedin_url": "optional",
                        "github_url": "optional",
                        "portfolio_url": "optional",
                    },
                    "education": {
                        "college_name": "required",
                        "degree": "required",
                        "graduation_year": "required",
                        "cgpa": "optional",
                        "backlogs": "required",
                    },
                    "professional": {
                        "experience_level": "required",
                        "previous_company": "required",
                        "technical_skills": "required",
                    },
                },
                "custom_questions": [
                    {
                        "question_text": "Are you willing to relocate?",
                        "question_type": "yes_no",
                        "is_required": True,
                        "display_order": 0,
                    },
                    {
                        "question_text": "Notice period preference",
                        "question_type": "single_select",
                        "options": ["Immediate", "15 Days", "30 Days"],
                        "is_required": True,
                        "display_order": 1,
                    },
                    {
                        "question_text": "Frameworks you have shipped with",
                        "question_type": "multiple_select",
                        "options": ["FastAPI", "Next.js", "Django"],
                        "is_required": False,
                        "display_order": 2,
                    },
                    {
                        "question_text": "Expected CTC (LPA)",
                        "question_type": "number",
                        "is_required": False,
                        "display_order": 3,
                    },
                ],
                "publish_immediately": True,
            },
        )
        assert job_res.status_code == 201, job_res.text
        job_id = job_res.json()["id"]

        # Verify disallowed fields stripped & locked core identity fields stay required
        job_detail = client.get(f"/api/v1/recruiter/jobs/{job_id}", headers=rec_h)
        assert job_detail.status_code == 200
        reqs = job_detail.json()["application_requirements"]
        assert reqs["standard"]["full_name"] == "required"
        assert reqs["standard"]["email"] == "required"
        assert reqs["standard"]["phone"] == "required"
        assert reqs["standard"]["resume"] == "required"
        assert reqs["standard"]["portfolio_url"] == "optional"
        assert "profile_photo" not in reqs["standard"]
        assert "current_location" not in reqs["standard"]
        cqs = job_detail.json()["custom_questions"]
        assert len(cqs) == 4

        # TEST 2 & 3 & 4 & 5 & 6: Student opens Apply Now bootstrap form -> auto-prefilled real data
        form_res = client.get(f"/api/v1/applications/jobs/{job_id}/form", headers=stu_h)
        assert form_res.status_code == 200, form_res.text
        form_data = form_res.json()
        assert form_data["prefill"]["personal"]["email"] == "student@mastry.in"
        assert "profile_photo" not in form_data["prefill"]["personal"]
        assert "current_location" not in form_data["prefill"]["personal"]
        assert len(form_data["custom_questions"]) == 4
        assert len(form_data["prefill"]["resumes"]) >= 1
        resume_id = form_data["prefill"]["resumes"][0]["id"]

        # Save draft first
        draft_res = client.put(
            f"/api/v1/applications/jobs/{job_id}/draft",
            headers=stu_h,
            json={
                "resume_id": resume_id,
                "personal": {
                    "full_name": "Aarav Sharma",
                    "email": "student@mastry.in",
                    "phone": "9876543210",
                    "linkedin_url": "",
                    "github_url": "",
                    "portfolio_url": "",
                },
                "education": {"college_name": "HIT", "degree": "B.Tech", "graduation_year": "2027", "backlogs": "no"},
                "professional": {"experience_level": "fresher", "technical_skills": "Python, FastAPI"},
                "question_answers": [{"question_id": cqs[0]["id"], "answer": "Yes"}],
            },
        )
        assert draft_res.status_code == 200, draft_res.text
        assert draft_res.json()["status"] == "draft"

        # Recruiter must NOT see draft applications
        assert not any(a["job_id"] == job_id for a in client.get("/api/v1/recruiter/applicants", headers=rec_h).json())

        # Missing required question must fail with 422
        bad_apply = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers=stu_h,
            json={
                "resume_id": resume_id,
                "personal": {
                    "full_name": "Aarav Sharma",
                    "email": "student@mastry.in",
                    "phone": "9876543210",
                    "linkedin_url": "",
                    "github_url": "",
                    "portfolio_url": "",
                },
                "education": {"college_name": "HIT", "degree": "B.Tech", "graduation_year": "2027", "backlogs": "no"},
                "professional": {"experience_level": "fresher", "technical_skills": "Python, FastAPI"},
                "question_answers": [{"question_id": cqs[0]["id"], "answer": "Yes"}],
                "consented": True,
            },
        )
        assert bad_apply.status_code == 422

        # TEST 7 & 8: Submit valid application (fresher with empty previous_company & empty optional URLs!)
        apply_res = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers=stu_h,
            json={
                "resume_id": resume_id,
                "personal": {
                    "full_name": "Aarav Sharma",
                    "email": "student@mastry.in",
                    "phone": "9876543210",
                    "linkedin_url": "",
                    "github_url": "",
                    "portfolio_url": "",
                },
                "education": {
                    "college_name": "HIT Hyderabad",
                    "degree": "B.Tech",
                    "branch": "CSE",
                    "current_year": "Final Year",
                    "current_semester": "8th Semester",
                    "graduation_year": "2027",
                    "cgpa": "8.4",
                    "backlogs": "no",
                },
                "professional": {
                    "experience_level": "fresher",
                    "previous_company": "",
                    "previous_role": "",
                    "technical_skills": "Python, FastAPI, SQL",
                },
                "question_answers": [
                    {"question_id": cqs[0]["id"], "answer": "Yes"},
                    {"question_id": cqs[1]["id"], "answer": "Immediate"},
                    {"question_id": cqs[2]["id"], "answer": ["FastAPI", "Next.js"]},
                    {"question_id": cqs[3]["id"], "answer": "10"},
                ],
                "save_to_profile": True,
                "consented": True,
            },
        )
        assert apply_res.status_code == 201, apply_res.text
        app_id = apply_res.json()["id"]
        assert apply_res.json()["status"] == "submitted"
        assert apply_res.json()["application_snapshot"]["education"]["current_semester"] == "8th Semester"

        # Duplicate application blocked with 409
        dup_res = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers=stu_h,
            json={"resume_id": resume_id, "consented": True},
        )
        assert dup_res.status_code == 409

        # TEST 9: Recruiter views submitted application, snapshot, and answers
        apps_list = client.get(f"/api/v1/recruiter/applicants?job_id={job_id}", headers=rec_h).json()
        assert len(apps_list) == 1
        assert apps_list[0]["application_snapshot"]["personal"]["phone"] == "9876543210"
        assert any(a["question"] == "Notice period preference" and a["answer"] == "Immediate" for a in apps_list[0]["answers"])

        # Protect historical applications: editing/deleting an answered question returns 409!
        lock_edit = client.patch(
            f"/api/v1/recruiter/jobs/{job_id}/questions/{cqs[0]['id']}",
            headers=rec_h,
            json={"question_text": "Changed text?", "question_type": "short_answer"},
        )
        assert lock_edit.status_code == 409
        lock_del = client.delete(
            f"/api/v1/recruiter/jobs/{job_id}/questions/{cqs[0]['id']}",
            headers=rec_h,
        )
        assert lock_del.status_code == 409

        # Unused question CAN be added and deleted cleanly
        new_q = client.post(
            f"/api/v1/recruiter/jobs/{job_id}/questions",
            headers=rec_h,
            json={"question_text": "Preferred interview slot?", "question_type": "date", "is_required": False},
        )
        assert new_q.status_code == 201
        del_q = client.delete(f"/api/v1/recruiter/jobs/{job_id}/questions/{new_q.json()['id']}", headers=rec_h)
        assert del_q.status_code == 200

        # TEST 10 & 11: Recruiter updates status -> Student sees update
        stage_res = client.patch(
            f"/api/v1/recruiter/applications/{app_id}/stage",
            headers=rec_h,
            json={"status": "shortlisted", "note": "Great API project — moving to next round!"},
        )
        assert stage_res.status_code == 200
        stu_app = client.get(f"/api/v1/applications/{app_id}", headers=stu_h).json()
        assert stu_app["status"] == "shortlisted"
        assert any("Great API project" in (e.get("note") or "") for e in stu_app["events"])

        # TEST 12: Unauthorized / other users cannot access private application or resume download
        with TestClient(app) as anon_client:
            assert anon_client.get(f"/api/v1/applications/{app_id}").status_code == 401
        assert client.get(f"/api/v1/applications/{app_id}", headers=rec_h).status_code == 404
        assert client.get(f"/api/v1/recruiter/applicants/{app_id}/resume/download", headers=stu_h).status_code == 403
