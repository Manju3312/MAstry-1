"""Tests for the 6-template ATS-safe resume engine and download/render endpoints."""
from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path

import docx
import pymupdf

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
    render_resume_docx,
    render_resume_html,
    render_resume_pdf,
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


def test_all_six_templates_export_real_pdf_and_docx():
    sample_md = """# Ananya Reddy
ananya.reddy@example.com | +91 9876543210 | linkedin.com/in/ananya

## Target Summary
Backend engineer specializing in **Python**, **FastAPI**, and **PostgreSQL**.

## Experience
### Software Engineering Intern - Acme Corp (2025)
- Built REST APIs with **99.9% uptime** serving 50k requests/day.

## Education
### B.Tech in Computer Science - IIT Hyderabad (2026)
- CGPA: 8.9/10
"""
    for tid in RESUME_TEMPLATES:
        pdf_bytes = render_resume_pdf(sample_md, tid, title="Ananya Reddy Resume")
        assert pdf_bytes.startswith(b"%PDF-"), f"{tid}: invalid PDF header"
        pdf_doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        pdf_text = "\n".join(page.get_text() for page in pdf_doc)
        pdf_doc.close()
        assert "Ananya Reddy" in pdf_text
        assert "Acme Corp" in pdf_text
        assert "TARGET SUMMARY" in pdf_text.upper()

        docx_bytes = render_resume_docx(sample_md, tid, title="Ananya Reddy Resume")
        assert docx_bytes[:2] == b"PK", f"{tid}: invalid DOCX zip header"
        word_doc = docx.Document(io.BytesIO(docx_bytes))
        word_paras = [p.text for p in word_doc.paragraphs if p.text.strip()]
        assert "Ananya Reddy" in word_paras
        assert "Software Engineering Intern - Acme Corp (2025)" in word_paras
        assert "EXPERIENCE" in word_paras


def test_resume_templates_api_tailor_render_and_download():
    with TestClient(app) as client:
        tpl_res = client.get("/api/v1/resumes/templates")
        assert tpl_res.status_code == 200
        assert len(tpl_res.json()["templates"]) == 6

        from unittest.mock import patch
        from app.services.seed import DEMO_PASSWORD

        with patch("app.api.v1.auth.supabase_admin_configured", return_value=False):
            login = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": DEMO_PASSWORD})
        assert login.status_code == 200, login.text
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

        # Default download is real PDF
        default_dl = client.get(
            f"/api/v1/resumes/versions/{ver['id']}/download?template=mastry-classic",
            headers=headers,
        )
        assert default_dl.status_code == 200
        assert default_dl.headers.get("content-type", "").startswith("application/pdf")
        assert default_dl.content.startswith(b"%PDF-")
        assert ".pdf" in default_dl.headers.get("content-disposition", "")

        # Explicit PDF download
        pdf_dl = client.get(
            f"/api/v1/resumes/versions/{ver['id']}/download?format=pdf&template=campus-fresher",
            headers=headers,
        )
        assert pdf_dl.status_code == 200
        assert pdf_dl.content.startswith(b"%PDF-")
        pdf_doc = pymupdf.open(stream=pdf_dl.content, filetype="pdf")
        assert len(pdf_doc) >= 1
        assert len("".join(p.get_text() for p in pdf_doc).strip()) > 30
        pdf_doc.close()

        # Word (.docx) download
        docx_dl = client.get(
            f"/api/v1/resumes/versions/{ver['id']}/download?format=docx&template=modern-executive",
            headers=headers,
        )
        assert docx_dl.status_code == 200
        assert "wordprocessingml.document" in docx_dl.headers.get("content-type", "")
        assert docx_dl.content[:2] == b"PK"
        assert ".docx" in docx_dl.headers.get("content-disposition", "")
        word_doc = docx.Document(io.BytesIO(docx_dl.content))
        assert len([p.text for p in word_doc.paragraphs if p.text.strip()]) >= 3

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
