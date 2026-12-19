"""Tests for MAstry AI specialist agent registry, isolated memory, learning progress,
hybrid job matching, and multimodal attachment extraction guards.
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


def test_ai_specialist_agents_memory_isolation_and_learning():
    with TestClient(app) as client:
        stu_tok = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"}).json()["access_token"]
        rec_tok = client.post("/api/v1/auth/login", json={"email": "recruiter@mastry.in", "password": "Demo@12345"}).json()["access_token"]
        stu_h = _auth(stu_tok)
        rec_h = _auth(rec_tok)

        # Separate specialist agents returned per role
        stu_agents = [a["id"] for a in client.get("/api/v1/ai/agents", headers=stu_h).json()["agents"]]
        rec_agents = [a["id"] for a in client.get("/api/v1/ai/agents", headers=rec_h).json()["agents"]]
        for expected in ("orchestrator", "tutor", "exam-prep", "coding", "resume-optimizer", "cover-letter", "job-matching"):
            assert expected in stu_agents
        for expected in ("orchestrator", "jd-assistant", "candidate-assistant", "hiring-insights"):
            assert expected in rec_agents

        # Memory CRUD & strict user isolation
        mem = client.post(
            "/api/v1/ai/memory",
            headers=stu_h,
            json={"category": "goal", "memory_key": "Target Role", "memory_value": "AI Backend Engineer"},
        )
        assert mem.status_code == 201
        mem_id = mem.json()["id"]

        # Recruiter cannot read, edit, or delete student's private memory!
        assert not any(m["id"] == mem_id for m in client.get("/api/v1/ai/memory", headers=rec_h).json())
        assert client.patch(f"/api/v1/ai/memory/{mem_id}", headers=rec_h, json={"memory_value": "hack"}).status_code == 404
        assert client.delete(f"/api/v1/ai/memory/{mem_id}", headers=rec_h).status_code == 404

        assert client.patch(f"/api/v1/ai/memory/{mem_id}", headers=stu_h, json={"memory_value": "Full-Stack AI Engineer"}).status_code == 200
        assert client.delete(f"/api/v1/ai/memory/{mem_id}", headers=stu_h).status_code == 200

        # Learning progress save & read
        lp = client.post(
            "/api/v1/ai/learning",
            headers=stu_h,
            json={"subject": "DBMS", "topic": "Normalization", "mode": "beginner", "mastery_percent": 65},
        )
        assert lp.status_code == 201
        assert any(r["topic"] == "Normalization" and r["mastery_percent"] == 65 for r in client.get("/api/v1/ai/learning", headers=stu_h).json())

        # Hybrid deterministic-first job match on first published job
        jobs = client.get("/api/v1/jobs").json()["items"]
        if jobs:
            m = client.post(f"/api/v1/ai/jobs/{jobs[0]['id']}/match", headers=stu_h)
            assert m.status_code == 200
            assert m.json()["eligibility_status"] in {"eligible", "ineligible"}
            assert 0 <= m.json()["match_score"] <= 100

        # Attachment extract rejects fake PDF and accepts real text/md
        bad_pdf = client.post(
            "/api/v1/ai/attachments/extract",
            headers=stu_h,
            files={"file": ("fake.pdf", b"not a real pdf", "application/pdf")},
        )
        assert bad_pdf.status_code == 415

        ok_md = client.post(
            "/api/v1/ai/attachments/extract",
            headers=stu_h,
            files={"file": ("notes.md", b"# OS Notes\nDeadlock conditions", "text/markdown")},
        )
        assert ok_md.status_code == 200
        assert "Deadlock conditions" in ok_md.json()["excerpt"]
