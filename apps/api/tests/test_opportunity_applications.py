"""End-to-end tests for native Opportunity Applications (Hackathons, Scholarships, Fellowships, Internships)."""
from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.main import app


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_opportunity_application_full_lifecycle():
    with TestClient(app) as client:
        rec_login = client.post(
            "/api/v1/auth/login",
            json={"email": "recruiter@mastry.in", "password": "Demo@12345"},
        )
        assert rec_login.status_code == 200, rec_login.text
        rec_h = _auth(rec_login.json()["access_token"])

        stu_login = client.post(
            "/api/v1/auth/login",
            json={"email": "student@mastry.in", "password": "Demo@12345"},
        )
        assert stu_login.status_code == 200, stu_login.text
        stu_h = _auth(stu_login.json()["access_token"])

        suffix = uuid.uuid4().hex[:6]
        created = client.post(
            "/api/v1/recruiter/opportunities",
            headers=rec_h,
            json={
                "title": f"National AI Hackathon {suffix}",
                "category": "hackathon",
                "organizer": "MHAstry Test Org",
                "mode": "online",
                "location": "Pan-India",
                "deadline_at": "2027-06-30T23:59:00Z",
                "description": "48-hour AI innovation hackathon open to engineers, designers, and researchers.",
                "published": True,
            },
        )
        assert created.status_code == 201, created.text
        opp_id = created.json()["id"]

        # Reject invalid portfolio URL
        bad_url = client.post(
            f"/api/v1/opportunities/{opp_id}/apply",
            headers=stu_h,
            json={
                "full_name": "Demo Candidate",
                "email": "student@mastry.in",
                "portfolio_url": "javascript:alert(1)",
            },
        )
        assert bad_url.status_code == 422

        # Apply successfully
        apply_res = client.post(
            f"/api/v1/opportunities/{opp_id}/apply",
            headers=stu_h,
            json={
                "full_name": "Demo Candidate",
                "email": "student@mastry.in",
                "phone": "+91 9876543210",
                "college_or_company": "Demo Institute",
                "portfolio_url": "https://github.com/example/ai-hackathon",
                "motivation": "Building a real-time career guidance assistant for graduates.",
            },
        )
        assert apply_res.status_code == 201, apply_res.text
        app_id = apply_res.json()["id"]
        assert apply_res.json()["status"] == "submitted"

        # Duplicate application blocked with 409
        dup_res = client.post(
            f"/api/v1/opportunities/{opp_id}/apply",
            headers=stu_h,
            json={
                "full_name": "Demo Candidate",
                "email": "student@mastry.in",
            },
        )
        assert dup_res.status_code == 409

        # Candidate sees submitted application in /opportunities/me/applications
        my_apps = client.get("/api/v1/opportunities/me/applications", headers=stu_h)
        assert my_apps.status_code == 200
        matched_my = [row for row in my_apps.json() if row["id"] == app_id]
        assert len(matched_my) == 1
        assert matched_my[0]["opportunity_id"] == opp_id
        assert matched_my[0]["status"] == "submitted"

        # Recruiter sees applicants_count == 1 in /recruiter/opportunities
        rec_opps = client.get("/api/v1/recruiter/opportunities", headers=rec_h)
        assert rec_opps.status_code == 200
        target_opp = [row for row in rec_opps.json() if row["id"] == opp_id]
        assert len(target_opp) == 1
        assert target_opp[0]["applicants_count"] == 1

        # Recruiter fetches full applicant detail
        applicants = client.get(f"/api/v1/recruiter/opportunities/{opp_id}/applicants", headers=rec_h)
        assert applicants.status_code == 200
        assert len(applicants.json()) == 1
        cand_row = applicants.json()[0]
        assert cand_row["id"] == app_id
        assert cand_row["full_name"] == "Demo Candidate"
        assert cand_row["portfolio_url"] == "https://github.com/example/ai-hackathon"

        # Recruiter updates status to shortlisted with note
        stage_res = client.patch(
            f"/api/v1/recruiter/opportunity-applications/{app_id}/stage",
            headers=rec_h,
            json={"status": "shortlisted", "note": "Great project pitch! Welcome to Round 2."},
        )
        assert stage_res.status_code == 200, stage_res.text
        assert stage_res.json()["status"] == "shortlisted"
        assert stage_res.json()["recruiter_note"] == "Great project pitch! Welcome to Round 2."

        # Candidate sees updated status & note + in-app notification
        my_apps_after = client.get("/api/v1/opportunities/me/applications", headers=stu_h)
        updated_my = [row for row in my_apps_after.json() if row["id"] == app_id]
        assert updated_my[0]["status"] == "shortlisted"
        assert updated_my[0]["recruiter_note"] == "Great project pitch! Welcome to Round 2."

        notifs = client.get("/api/v1/notifications", headers=stu_h)
        assert notifs.status_code == 200
        assert any(f"Program Update: National AI Hackathon {suffix}" in (n.get("title") or "") for n in notifs.json())

        # Clean up (cascades / removes application)
        del_res = client.delete(f"/api/v1/recruiter/opportunities/{opp_id}", headers=rec_h)
        assert del_res.status_code == 200
        assert del_res.json()["deleted"] is True
