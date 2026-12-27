"""Tests for Recruiter Opportunities CRUD (Hackathons, Scholarships, Fellowships, Internships)."""
from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.main import app


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_recruiter_opportunities_lifecycle_and_validation():
    with TestClient(app) as client:
        rec_login = client.post(
            "/api/v1/auth/login",
            json={"email": "recruiter@mastry.in", "password": "Demo@12345"},
        )
        assert rec_login.status_code == 200, rec_login.text
        rec_h = _auth(rec_login.json()["access_token"])

        # Reject invalid category and non-http URL
        bad_cat = client.post(
            "/api/v1/recruiter/opportunities",
            headers=rec_h,
            json={"title": "Invalid Event", "category": "meetup", "description": "Valid long description text here."},
        )
        assert bad_cat.status_code == 422

        bad_url = client.post(
            "/api/v1/recruiter/opportunities",
            headers=rec_h,
            json={
                "title": "Bad URL Hackathon",
                "category": "hackathon",
                "description": "Build innovative products in 48 hours with mentorship.",
                "apply_url": "javascript:alert(1)",
            },
        )
        assert bad_url.status_code == 422

        suffix = uuid.uuid4().hex[:6]
        created_ids: dict[str, str] = {}
        for cat in ("hackathon", "scholarship", "fellowship", "internship"):
            res = client.post(
                "/api/v1/recruiter/opportunities",
                headers=rec_h,
                json={
                    "title": f"MHAstry {cat.title()} {suffix}",
                    "category": cat,
                    "mode": "online",
                    "location": "Pan-India",
                    "deadline_at": "2027-03-31T23:59:00Z",
                    "apply_url": f"https://example.com/apply/{cat}-{suffix}",
                    "description": f"Official {cat} program published by verified employer for testing.",
                    "published": True,
                },
            )
            assert res.status_code == 201, res.text
            created_ids[cat] = res.json()["id"]

        # Confirm all 4 appear in recruiter list
        mine = client.get("/api/v1/recruiter/opportunities", headers=rec_h)
        assert mine.status_code == 200
        mine_ids = {row["id"] for row in mine.json()}
        assert set(created_ids.values()).issubset(mine_ids)

        # Confirm public filtered endpoint returns exact category
        pub_hack = client.get("/api/v1/opportunities?category=hackathon")
        assert pub_hack.status_code == 200
        assert any(o["id"] == created_ids["hackathon"] for o in pub_hack.json())

        # Unpublish hides from public listing
        unpub = client.patch(
            f"/api/v1/recruiter/opportunities/{created_ids['scholarship']}",
            headers=rec_h,
            json={"published": False},
        )
        assert unpub.status_code == 200
        assert unpub.json()["published"] is False
        pub_sch = client.get("/api/v1/opportunities?category=scholarship")
        assert not any(o["id"] == created_ids["scholarship"] for o in pub_sch.json())

        # Clean up via DELETE
        for oid in created_ids.values():
            d = client.delete(f"/api/v1/recruiter/opportunities/{oid}", headers=rec_h)
            assert d.status_code == 200
            assert d.json()["deleted"] is True
