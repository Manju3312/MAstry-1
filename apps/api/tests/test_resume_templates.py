"""Tests for the 6-template ATS-safe resume engine and download/render endpoints."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-resume-tpl-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.resume_templates import (  # noqa: E402
    RESUME_TEMPLATES,
    list_resume_templates,
    render_resume_html,
    resolve_template_id,
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_six_resume_templates_render_distinctly_and_escape_xss():
    tpls = list_resume_templates()
    assert len(tpls) == 6
    assert resolve_template_id("mastry-clean") == "mastry-classic"
    assert resolve_template_id("unknown-tpl") == "mastry-classic"

    sample_md = """# Aarav <script>alert(1)</script>
aarav@example.com | Hyderabad

## Target Summary
Built Python FastAPI systems.

## Core Skills
Python, FastAPI, PostgreSQL

## Education
B.Tech CSE 2027, CGPA 8.4
"""
    rendered = {tid: render_resume_html(sample_md, tid, title="Aarav Resume") for tid in RESUME_TEMPLATES}
    import html as _html
    for tid, doc in rendered.items():
        assert "<script>alert(1)</script>" not in doc
        assert "&lt;script&gt;alert(1)&lt;/script&gt;" in doc
        assert _html.escape(RESUME_TEMPLATES[tid]["name"]) in doc
    assert '<div class="sidebar-layout">' in rendered["compact-sidebar"]
    assert '<div class="sidebar-layout">' not in rendered["mastry-classic"]


def test_resume_templates_api_tailor_render_and_download():
    with TestClient(app) as client:
        tpl_res = client.get("/api/v1/resumes/templates")
        assert tpl_res.status_code == 200
        assert len(tpl_res.json()["templates"]) == 6

        login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"})
        headers = _auth(login.json()["access_token"])
        jobs = client.get("/api/v1/jobs").json()["items"]
        target_job = jobs[0]

        tailored = client.post(
            "/api/v1/resumes/tailor",
            headers=headers,
            json={"job_id": target_job["id"], "template_name": "campus-fresher"},
        )
        assert tailored.status_code == 201
        ver = tailored.json()
        assert ver["template_name"] == "campus-fresher"

        render_res = client.get(f"/api/v1/resumes/versions/{ver['id']}/render?template=modern-executive", headers=headers)
        assert render_res.status_code == 200
        assert "Modern Executive" in render_res.text

        html_dl = client.get(
            f"/api/v1/resumes/versions/{ver['id']}/download?format=html&template=tech-minimal",
            headers=headers,
        )
        assert html_dl.status_code == 200
        assert "Tech Minimal" in html_dl.text
        assert "attachment;" in html_dl.headers.get("content-disposition", "")

        md_dl = client.get(f"/api/v1/resumes/versions/{ver['id']}/download?format=md", headers=headers)
        assert md_dl.status_code == 200
        assert md_dl.text.startswith("# ")
