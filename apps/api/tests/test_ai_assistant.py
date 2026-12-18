"""Tests for the MAstry AI assistant API surface (auth, isolation, admin gates)."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login(client: TestClient, email: str, password: str = "Demo@12345") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return _auth(res.json()["access_token"])


def test_ai_endpoints_require_auth():
    with TestClient(app) as anon:
        assert anon.get("/api/v1/ai/conversations").status_code in (401, 403)
        assert anon.post("/api/v1/ai/chat", json={"message": "hi"}).status_code in (401, 403)
        assert anon.get("/api/v1/ai/usage").status_code in (401, 403)


def test_conversation_isolation_and_usage():
    with TestClient(app) as client:
        student = _login(client, "student@mastry.in")
        convs = client.get("/api/v1/ai/conversations", headers=student)
        assert convs.status_code == 200
        assert isinstance(convs.json(), list)

        # Cannot read/delete a conversation that doesn't exist or isn't theirs
        assert client.get("/api/v1/ai/conversations/00000000-0000-0000-0000-000000000000", headers=student).status_code == 404
        assert client.delete("/api/v1/ai/conversations/00000000-0000-0000-0000-000000000000", headers=student).status_code == 404

        usage = client.get("/api/v1/ai/usage", headers=student)
        assert usage.status_code == 200
        assert "messages_30d" in usage.json()


def test_admin_knowledge_requires_admin():
    with TestClient(app) as client:
        student = _login(client, "student@mastry.in")
        assert client.get("/api/v1/admin/ai/knowledge", headers=student).status_code == 403
        assert client.get("/api/v1/admin/ai/analytics", headers=student).status_code == 403
        assert client.post("/api/v1/admin/ai/knowledge/test", headers=student, json={"question": "hi"}).status_code == 403

        admin = _login(client, "admin@mastry.in")
        assert client.get("/api/v1/admin/ai/knowledge", headers=admin).status_code == 200
        assert client.get("/api/v1/admin/ai/analytics", headers=admin).status_code == 200


def test_knowledge_document_lifecycle():
    with TestClient(app) as client:
        admin = _login(client, "admin@mastry.in")
        created = client.post(
            "/api/v1/admin/ai/knowledge",
            headers=admin,
            data={"title": "Test Policy Doc", "category": "policies", "content": "Students must verify their email before applying to jobs on MAstry."},
        )
        assert created.status_code == 201, created.text
        doc = created.json()
        assert doc["status"] == "draft"

        pub = client.post(f"/api/v1/admin/ai/knowledge/{doc['id']}/publish", headers=admin)
        assert pub.status_code == 200
        assert pub.json()["status"] == "published"

        test = client.post("/api/v1/admin/ai/knowledge/test", headers=admin, json={"question": "email verification before applying"})
        assert test.status_code == 200
        assert any(s["title"] == "Test Policy Doc" for s in test.json()["sources"])

        arch = client.delete(f"/api/v1/admin/ai/knowledge/{doc['id']}", headers=admin)
        assert arch.status_code == 200
        assert arch.json()["status"] == "archived"


def test_knowledge_file_upload_ingests_chunks():
    with TestClient(app) as client:
        admin = _login(client, "admin@mastry.in")
        created = client.post(
            "/api/v1/admin/ai/knowledge",
            headers=admin,
            data={"title": "Uploaded Guide", "category": "product"},
            files={"file": ("guide.txt", b"MAstry supports PDF and DOCX knowledge uploads for the assistant.", "text/plain")},
        )
        assert created.status_code == 201, created.text
        doc = created.json()
        assert doc["filename"] == "guide.txt"
        assert doc["chunk_count"] >= 1
        assert doc["processing_status"] in {"partial", "ready"}

        reindexed = client.post(f"/api/v1/admin/ai/knowledge/{doc['id']}/reindex", headers=admin)
        assert reindexed.status_code == 200, reindexed.text
        assert reindexed.json()["ingest"]["chunks"] >= 1
        client.delete(f"/api/v1/admin/ai/knowledge/{doc['id']}", headers=admin)


def test_knowledge_rejects_bad_category_and_short_content():
    with TestClient(app) as client:
        admin = _login(client, "admin@mastry.in")
        bad_cat = client.post("/api/v1/admin/ai/knowledge", headers=admin, data={"title": "X", "category": "nope", "content": "x" * 50})
        assert bad_cat.status_code == 422
        short = client.post("/api/v1/admin/ai/knowledge", headers=admin, data={"title": "X", "category": "product", "content": "tiny"})
        assert short.status_code == 422


def test_knowledge_chunks_download_and_reindex_all():
    with TestClient(app) as client:
        admin = _login(client, "admin@mastry.in")
        created = client.post(
            "/api/v1/admin/ai/knowledge",
            headers=admin,
            data={
                "title": "Hybrid RAG Spec",
                "category": "policies",
                "content": "MAstry combines pgvector semantic cosine search with full-text fallback over published docs.",
            },
        )
        assert created.status_code == 201, created.text
        doc_id = created.json()["id"]

        chunks_res = client.get(f"/api/v1/admin/ai/knowledge/{doc_id}/chunks", headers=admin)
        assert chunks_res.status_code == 200
        assert len(chunks_res.json()["chunks"]) >= 1

        dl_res = client.get(f"/api/v1/admin/ai/knowledge/{doc_id}/download", headers=admin)
        assert dl_res.status_code == 200

        reindex_all = client.post("/api/v1/admin/ai/knowledge/reindex-all?force=false", headers=admin)
        assert reindex_all.status_code == 200
        assert "processed" in reindex_all.json()

        analytics = client.get("/api/v1/admin/ai/analytics", headers=admin).json()
        assert analytics["knowledge_docs_total"] >= 1
        assert analytics["knowledge_chunks_total"] >= 1

        client.delete(f"/api/v1/admin/ai/knowledge/{doc_id}", headers=admin)
