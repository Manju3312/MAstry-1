"""Comprehensive CRUD completeness tests across resumes, jobs, interviews, opportunities, messages, and notifications."""
from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.main import app


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_full_platform_crud_operations():
    with TestClient(app) as client:
        rec_token = client.post(
            "/api/v1/auth/login",
            json={"email": "recruiter@mastry.in", "password": "Demo@12345"},
        ).json()["access_token"]
        stu_token = client.post(
            "/api/v1/auth/login",
            json={"email": "student@mastry.in", "password": "Demo@12345"},
        ).json()["access_token"]
        rec_h = _auth(rec_token)
        stu_h = _auth(stu_token)

        suffix = uuid.uuid4().hex[:6]

        # 1. Resumes CRUD: upload two -> rename -> delete default -> verify other becomes default
        r1 = client.post(
            "/api/v1/resumes/upload",
            headers=stu_h,
            files={"file": (f"resume1_{suffix}.txt", b"Python FastAPI SQL React developer resume", "text/plain")},
            data={"title": "Original Resume 1", "set_default": "true"},
        )
        assert r1.status_code == 201, r1.text
        r1_id = r1.json()["id"]

        r2 = client.post(
            "/api/v1/resumes/upload",
            headers=stu_h,
            files={"file": (f"resume2_{suffix}.txt", b"Backend engineer Python Docker Postgres resume", "text/plain")},
            data={"title": "Original Resume 2", "set_default": "true"},
        )
        assert r2.status_code == 201, r2.text
        r2_id = r2.json()["id"]

        # Rename r2
        r2_patch = client.patch(
            f"/api/v1/resumes/{r2_id}",
            headers=stu_h,
            json={"title": f"Renamed Resume {suffix}"},
        )
        assert r2_patch.status_code == 200, r2_patch.text
        assert r2_patch.json()["title"] == f"Renamed Resume {suffix}"

        # Delete default r2 -> r1 should auto-promote to default
        r2_del = client.delete(f"/api/v1/resumes/{r2_id}", headers=stu_h)
        assert r2_del.status_code == 200, r2_del.text
        assert r2_del.json()["deleted"] is True

        resumes_after = client.get("/api/v1/resumes", headers=stu_h).json()
        assert any(r["id"] == r1_id and r["is_default"] for r in resumes_after)
        assert client.delete(f"/api/v1/resumes/{r1_id}", headers=stu_h).status_code == 200

        # 2. Recruiter Jobs CRUD: create -> invalid deadline PATCH 422 -> valid PATCH -> DELETE
        job_res = client.post(
            "/api/v1/recruiter/jobs",
            headers=rec_h,
            json={
                "title": f"CRUD Test Engineer {suffix}",
                "description": "End-to-end CRUD testing role for backend, frontend, and database checks.",
                "employment_type": "full_time",
                "work_mode": "remote",
                "required_skills": ["Python", "SQL"],
                "publish_immediately": True,
            },
        )
        assert job_res.status_code == 201, job_res.text
        job_id = job_res.json()["id"]

        bad_dl = client.patch(
            f"/api/v1/recruiter/jobs/{job_id}",
            headers=rec_h,
            json={"deadline_at": "not-a-date"},
        )
        assert bad_dl.status_code == 422

        # 3. Student applies -> Recruiter schedules, updates, and cancels interview
        apply_job = client.post(
            f"/api/v1/applications/jobs/{job_id}/apply",
            headers=stu_h,
            json={"answers": {}},
        )
        assert apply_job.status_code == 201, apply_job.text
        app_id = apply_job.json()["id"]

        iv_res = client.post(
            f"/api/v1/recruiter/applications/{app_id}/interviews",
            headers=rec_h,
            params={
                "title": "System Design Round",
                "scheduled_at": "2027-05-01T10:00:00Z",
                "meeting_link": "https://meet.example.com/round1",
            },
        )
        assert iv_res.status_code == 201, iv_res.text
        iv_id = iv_res.json()["id"]

        iv_patch = client.patch(
            f"/api/v1/recruiter/interviews/{iv_id}",
            headers=rec_h,
            json={"title": "Updated Design Round", "status": "rescheduled"},
        )
        assert iv_patch.status_code == 200, iv_patch.text
        assert iv_patch.json()["title"] == "Updated Design Round"
        assert iv_patch.json()["status"] == "rescheduled"

        iv_del = client.delete(f"/api/v1/recruiter/interviews/{iv_id}", headers=rec_h)
        assert iv_del.status_code == 200, iv_del.text

        # Delete job (cleans up application + child rows cleanly)
        job_del = client.delete(f"/api/v1/recruiter/jobs/{job_id}", headers=rec_h)
        assert job_del.status_code == 200, job_del.text
        assert client.get(f"/api/v1/recruiter/jobs/{job_id}", headers=rec_h).status_code == 404

        # 4. Opportunity Application withdraw + 409 guard
        opp_res = client.post(
            "/api/v1/recruiter/opportunities",
            headers=rec_h,
            json={
                "title": f"CRUD Fellowship {suffix}",
                "category": "fellowship",
                "description": "Fellowship testing native apply and withdraw state guards end-to-end.",
                "published": True,
            },
        )
        assert opp_res.status_code == 201
        opp_id = opp_res.json()["id"]
        opp_app = client.post(
            f"/api/v1/opportunities/{opp_id}/apply",
            headers=stu_h,
            json={"full_name": "Demo Candidate", "email": "student@mastry.in"},
        )
        assert opp_app.status_code == 201
        oa_id = opp_app.json()["id"]

        w_res = client.post(f"/api/v1/opportunities/applications/{oa_id}/withdraw", headers=stu_h)
        assert w_res.status_code == 200
        assert w_res.json()["status"] == "withdrawn"
        assert client.post(f"/api/v1/opportunities/applications/{oa_id}/withdraw", headers=stu_h).status_code == 409
        assert client.patch(
            f"/api/v1/recruiter/opportunity-applications/{oa_id}/stage",
            headers=rec_h,
            json={"status": "shortlisted"},
        ).status_code == 409
        assert client.delete(f"/api/v1/recruiter/opportunities/{opp_id}", headers=rec_h).status_code == 200

        # 5. Community Messages CRUD: post -> edit -> delete
        comms = client.get("/api/v1/communities", headers=stu_h).json()
        assert comms and comms[0]["channels"]
        ch_id = comms[0]["channels"][0]["id"]
        msg_res = client.post(
            f"/api/v1/channels/{ch_id}/messages",
            headers=stu_h,
            json={"body": f"Initial CRUD test message {suffix}"},
        )
        assert msg_res.status_code == 201, msg_res.text
        msg_id = msg_res.json()["id"]

        msg_patch = client.patch(
            f"/api/v1/messages/{msg_id}",
            headers=stu_h,
            json={"body": f"Edited CRUD test message {suffix}"},
        )
        assert msg_patch.status_code == 200, msg_patch.text
        assert msg_patch.json()["body"] == f"Edited CRUD test message {suffix}"

        # Recruiter cannot edit student's message
        assert client.patch(
            f"/api/v1/messages/{msg_id}",
            headers=rec_h,
            json={"body": "Tampered message"},
        ).status_code == 403

        assert client.delete(f"/api/v1/messages/{msg_id}", headers=stu_h).status_code == 200

        # 6. Notifications read-all & delete
        read_all = client.post("/api/v1/notifications/read-all", headers=stu_h)
        assert read_all.status_code == 200
        notifs = client.get("/api/v1/notifications", headers=stu_h).json()
        if notifs:
            assert client.delete(f"/api/v1/notifications/{notifs[0]['id']}", headers=stu_h).status_code == 200

        # 7. Mock Interview Session create -> delete
        mock_res = client.post(
            "/api/v1/interviews/sessions",
            headers=stu_h,
            json={
                "target_role": "Backend Engineer",
                "question": "Explain database indexing.",
                "answer": "I built B-tree and GIN indexes in PostgreSQL which reduced query latency by 60 percent across millions of rows.",
            },
        )
        assert mock_res.status_code == 201, mock_res.text
        mock_id = mock_res.json()["id"]
        assert client.delete(f"/api/v1/interviews/sessions/{mock_id}", headers=stu_h).status_code == 200
