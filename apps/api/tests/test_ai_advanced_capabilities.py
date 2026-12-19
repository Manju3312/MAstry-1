"""Tests for upgraded MAstry AI capabilities:
- PPTX slide extraction inside /ai/attachments/extract
- Deterministic job eligibility marking missing fields as 'unknown_missing_data'
- Read-only application draft preview tool
- Owner-isolated /ai/tool-logs and cost estimate in /ai/usage
"""
from __future__ import annotations

import io
import os
import zipfile

from fastapi.testclient import TestClient

os.environ["DEMO_SEED"] = "true"
os.environ["EXPOSE_DEV_OTP"] = "true"
os.environ["APP_ENV"] = "development"

from app.core.database import SessionLocal  # noqa: E402
from app.integrations.gemini import estimate_cost_usd  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import AIToolExecutionLog, Job, Profile  # noqa: E402
from app.services.ai_assistant import _t_calculate_job_eligibility, _t_preview_application_draft  # noqa: E402


def _make_minimal_pptx(slide_text: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        xml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            f"<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>{slide_text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>"
            "</p:sld>"
        )
        zf.writestr("ppt/slides/slide1.xml", xml)
    return buf.getvalue()


def test_pptx_extraction_tool_logs_isolation_and_cost():
    assert estimate_cost_usd("gemini-3.5-flash-lite", 1000, 500) > 0

    with TestClient(app) as client:
        stu_tok = client.post("/api/v1/auth/login", json={"email": "student@mastry.in", "password": "Demo@12345"}).json()["access_token"]
        rec_tok = client.post("/api/v1/auth/login", json={"email": "recruiter@mastry.in", "password": "Demo@12345"}).json()["access_token"]
        stu_h = {"Authorization": f"Bearer {stu_tok}"}
        rec_h = {"Authorization": f"Bearer {rec_tok}"}

        # PPTX slide text extraction
        pptx_bytes = _make_minimal_pptx("Operating Systems Deadlock Prevention")
        res = client.post(
            "/api/v1/ai/attachments/extract",
            headers=stu_h,
            files={"file": ("lecture.pptx", pptx_bytes, "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
        )
        assert res.status_code == 200
        assert "Operating Systems Deadlock Prevention" in res.json()["excerpt"]

        # Usage includes cost estimate
        usage = client.get("/api/v1/ai/usage", headers=stu_h)
        assert usage.status_code == 200
        assert "estimated_cost_usd_30d" in usage.json()

        # Verify tool log owner isolation + eligibility/preview tools directly
        db = SessionLocal()
        try:
            stu = db.query(Profile).filter_by(email="student@mastry.in").first()
            job = db.query(Job).filter_by(status="published", verification_status="verified").first()
            assert stu is not None
            db.add(AIToolExecutionLog(user_id=stu.id, tool_name="calculate_job_eligibility", status="ok", latency_ms=12))
            db.commit()

            if job:
                elig = _t_calculate_job_eligibility(db, stu, {"job_ref": job.id})
                assert elig["eligibility_status"] in {"eligible", "ineligible", "unknown_missing_data"}
                assert "semantic_match_score" in elig

                prev = _t_preview_application_draft(db, stu, {"job_ref": job.id})
                assert prev["approval_required"] is True
                assert "fields_to_share" in prev
                assert "missing_required_fields" in prev
        finally:
            db.close()

        stu_logs = client.get("/api/v1/ai/tool-logs", headers=stu_h).json()
        rec_logs = client.get("/api/v1/ai/tool-logs", headers=rec_h).json()
        assert any(l["tool_name"] == "calculate_job_eligibility" for l in stu_logs)
        assert not any(l["tool_name"] == "calculate_job_eligibility" for l in rec_logs)
