"""Regression tests for personal AI memory deduplication/isolation and RAG hygiene."""
from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path
from unittest.mock import patch

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-mem-rag-{os.getpid()}.db"
os.environ.setdefault("APP_ENV", "development")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ.setdefault("JWT_SECRET", "test-secret-for-mastry-platform-32-chars-minimum")
os.environ["DEMO_SEED"] = "true"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import AIKnowledgeChunk, AIKnowledgeDocument, Profile  # noqa: E402
from app.services import ai_knowledge  # noqa: E402
from app.services.ai_knowledge import retrieve_chunks  # noqa: E402
from app.services.ai_assistant import _t_search_platform_docs  # noqa: E402


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signup_student(client: TestClient, tag: str) -> dict[str, str]:
    email = f"mem-{tag}-{uuid.uuid4().hex[:6]}@mastry-test.example"
    r = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": f"Mem Student {tag}",
            "email": email,
            "password": "StrongPassword!1",
            "account_type": "student",
            "accepted_terms": True,
        },
    )
    assert r.status_code == 201
    return _auth(r.json()["access_token"])


def test_memory_upsert_deduplicates_and_isolates_users():
    with TestClient(app) as client:
        h_a = _signup_student(client, "A")
        h_b = _signup_student(client, "B")

        m1 = client.post("/api/v1/ai/memory", headers=h_a, json={
            "category": "goal", "memory_key": "Target Role", "memory_value": "Backend Engineer",
        })
        assert m1.status_code == 201
        m2 = client.post("/api/v1/ai/memory", headers=h_a, json={
            "category": "goal", "memory_key": "target role", "memory_value": "AI Platform Engineer",
        })
        assert m2.status_code == 201
        assert m2.json()["id"] == m1.json()["id"]

        items_a = client.get("/api/v1/ai/memory", headers=h_a).json()
        assert len(items_a) == 1
        assert items_a[0]["memory_value"] == "AI Platform Engineer"

        # User B cannot see, update, or delete User A's memory
        assert client.get("/api/v1/ai/memory", headers=h_b).json() == []
        assert client.patch(f"/api/v1/ai/memory/{m1.json()['id']}", headers=h_b, json={"memory_value": "hack"}).status_code == 404
        assert client.delete(f"/api/v1/ai/memory/{m1.json()['id']}", headers=h_b).status_code == 404


def test_rag_excludes_archived_docs_and_flags_low_confidence():
    marker = f"uniquepolicytoken{uuid.uuid4().hex[:8]}"
    with SessionLocal() as db:
        doc = AIKnowledgeDocument(
            title="Test Archived Policy",
            category="policies",
            status="archived",
            version=1,
            content_text=f"Secret archived guidance mentioning {marker} only.",
            processing_status="ready",
            chunk_count=1,
        )
        db.add(doc)
        db.flush()
        db.add(AIKnowledgeChunk(
            document_id=doc.id,
            chunk_index=0,
            content=f"Secret archived guidance mentioning {marker} only.",
            content_hash=uuid.uuid4().hex,
            token_estimate=10,
        ))
        db.commit()

        hits = retrieve_chunks(db, marker, limit=4)
        assert hits == []

        student = db.query(Profile).filter_by(email="student@mastry.in").first()
        assert student is not None
        low_hits = [{"doc_title": "Weak Match", "doc_category": "product", "similarity": 0.31, "content": "Marginal excerpt"}]
        with patch("app.services.ai_knowledge.retrieve_chunks", return_value=low_hits):
            tool_out = _t_search_platform_docs(db, student, {"query": "something obscure"})
        assert tool_out["low_confidence"] is True
