"""MHAstry AI assistant API: chat, conversation history, feedback, usage,
and the admin knowledge centre."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, require_roles
from app.core.database import get_db
from app.integrations.gemini import estimate_cost_usd
from app.integrations.supabase_client import create_signed_private_url
from app.models.entities import (
    AIConversation,
    AIEvaluationRecord,
    AIFeedback,
    AIKnowledgeChunk,
    AIKnowledgeDocument,
    AIMessage,
    AIToolExecutionLog,
    AIUsageLog,
    AuditLog,
    Profile,
)
from app.services import ai_knowledge
from app.services.ai_assistant import (
    ASSISTANT_CONTEXTS,
    KNOWLEDGE_CATEGORIES,
    orchestrate_chat,
    serialize_conversation,
    stream_chat,
)

router = APIRouter(prefix="/ai", tags=["ai"])
admin_router = APIRouter(prefix="/admin/ai", tags=["admin-ai"])

MAX_KNOWLEDGE_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_KNOWLEDGE_EXT = {".txt", ".md", ".markdown", ".csv", ".json", ".pdf", ".docx", ".pptx", ".html", ".htm"}
KNOWLEDGE_BUCKET = "ai-knowledge"
_CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain", ".md": "text/markdown", ".markdown": "text/markdown",
    ".csv": "text/csv", ".json": "application/json", ".html": "text/html", ".htm": "text/html",
}


def _extract_pptx_text(raw: bytes, max_slides: int = 40) -> str:
    """Safely extract slide text from a PPTX zip archive using stdlib XML parsing."""
    import io
    import zipfile
    import xml.etree.ElementTree as ET

    slides_out: list[str] = []
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        slide_names = sorted(
            (n for n in zf.namelist() if re.match(r"^ppt/slides/slide\d+\.xml$", n)),
            key=lambda n: int(re.search(r"(\d+)", n).group(1)),  # type: ignore[union-attr]
        )[:max_slides]
        for idx, name in enumerate(slide_names, start=1):
            xml_bytes = zf.read(name)
            if len(xml_bytes) > 2 * 1024 * 1024:
                continue
            root = ET.fromstring(xml_bytes)
            texts = [el.text.strip() for el in root.iter() if el.tag.endswith("}t") and el.text and el.text.strip()]
            if texts:
                slides_out.append(f"## Slide {idx}\n" + " ".join(texts))
    return "\n\n".join(slides_out)


def _extract_document_text(filename: str, raw: bytes) -> str:
    """Extract plain text from supported document types (preview/excerpt)."""
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext == ".pdf":
        import pymupdf
        with pymupdf.open(stream=raw, filetype="pdf") as doc:
            return "\n\n".join(page.get_text() for page in doc[:50])  # cap at 50 pages
    if ext == ".docx":
        import docx
        document = docx.Document(__import__("io").BytesIO(raw))
        return "\n".join(p.text for p in document.paragraphs if p.text.strip())
    if ext == ".pptx":
        return _extract_pptx_text(raw)
    if ext in {".html", ".htm"}:
        import re as _re
        t = raw.decode("utf-8", errors="replace")
        t = _re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", t, flags=_re.I)
        return _re.sub(r"\s+", " ", _re.sub(r"<[^>]+>", " ", t))
    return raw.decode("utf-8", errors="replace")


def _ensure_knowledge_bucket() -> None:
    from app.integrations.supabase_client import get_supabase_admin
    client = get_supabase_admin()
    if not client:
        return
    try:
        client.storage.create_bucket(KNOWLEDGE_BUCKET, options={"public": False})
    except Exception:
        pass  # bucket exists or storage unavailable; upload will report status


def _store_original(doc_id: str, filename: str, raw: bytes) -> str | None:
    """Persist the original file in the private ai-knowledge bucket."""
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".bin"
    path = f"{doc_id}/{filename[:180]}"
    from app.integrations.supabase_client import upload_private_object
    res = upload_private_object(KNOWLEDGE_BUCKET, path, raw, _CONTENT_TYPES.get(ext, "application/octet-stream"))
    return path if res.get("uploaded") else None


def _download_original(doc: AIKnowledgeDocument) -> bytes | None:
    if not doc.storage_path:
        return None
    from app.integrations.supabase_client import get_supabase_admin
    client = get_supabase_admin()
    if not client:
        return None
    try:
        return client.storage.from_(KNOWLEDGE_BUCKET).download(doc.storage_path)
    except Exception:
        return None


def _run_ingestion(db: Session, doc: AIKnowledgeDocument) -> dict:
    """Ingest using the stored original when available, else content_text."""
    raw = _download_original(doc)
    filename = doc.filename or doc.title
    if raw is None:
        raw = (doc.content_text or "").encode("utf-8")
        if not filename.lower().endswith((".txt", ".md", ".markdown", ".csv", ".json", ".html")):
            filename = f"{filename}.txt"
    doc.processing_status = "processing"
    db.flush()
    result = ai_knowledge.ingest_document(db, doc, raw)
    doc.processed_at = datetime.now(timezone.utc)
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc)
    return result


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None
    assistant_context: str | None = Field(default=None, max_length=60)
    agent_id: str | None = Field(default=None, max_length=60)
    request_id: str | None = Field(default=None, max_length=80)


class CancelRequest(BaseModel):
    request_id: str = Field(min_length=4, max_length=80)


class EditMessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


class FeedbackRequest(BaseModel):
    rating: str = Field(pattern="^(up|down)$")
    comment: str | None = Field(default=None, max_length=1000)


def _own_conversation(db: Session, conv_id: str, user: Profile) -> AIConversation:
    conv = db.get(AIConversation, conv_id)
    if not conv or conv.user_id != user.id:
        raise HTTPException(404, "Conversation not found.")
    return conv


@router.post("/chat")
def ai_chat(payload: ChatRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        return orchestrate_chat(
            db, user, payload.message.strip(), payload.conversation_id,
            payload.assistant_context, agent_id=payload.agent_id,
            request_id=payload.request_id,
        )
    except PermissionError as exc:
        raise HTTPException(429, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.post("/chat/stream")
def ai_chat_stream(payload: ChatRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    """Server-Sent Events stream of typed assistant events (see stream_chat)."""
    req_id = payload.request_id or __import__("uuid").uuid4().hex

    def events():
        for ev in stream_chat(
            db, user, payload.message.strip(), payload.conversation_id,
            payload.assistant_context, request_id=req_id,
            agent_id=payload.agent_id,
        ):
            yield f"data: {json.dumps(ev)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/chat/cancel")
def cancel_chat_generation(payload: CancelRequest, user: Profile = Depends(get_current_user)):
    """Propagate stop/cancel signal to an in-flight streaming generation."""
    from app.services.ai.model_gateway import model_gateway
    cancelled = model_gateway.cancel(payload.request_id)
    return {"request_id": payload.request_id, "cancelled": cancelled}


@router.get("/contexts")
def list_contexts(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    """Specialized assistant contexts available to the caller's active roles."""
    from app.auth.dependencies import get_active_role_names
    roles = set(get_active_role_names(db, user.id))
    return [
        {"key": k, "label": v["label"]}
        for k, v in ASSISTANT_CONTEXTS.items()
        if roles & v["roles"]
    ]


@router.get("/conversations")
def list_conversations(
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.services.ai.conversation_engine import list_conversations as _list_convs
    return _list_convs(db, user, query=q, limit=limit, offset=offset)


@router.get("/conversations/{conv_id}")
def get_conversation(conv_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = _own_conversation(db, conv_id, user)
    return serialize_conversation(db, conv, include_messages=True)


@router.get("/conversations/{conv_id}/messages")
def get_conversation_messages(
    conv_id: str,
    limit: int = 50,
    offset: int = 0,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.services.ai.conversation_engine import get_messages_page
    conv = _own_conversation(db, conv_id, user)
    return get_messages_page(db, conv, limit=limit, offset=offset)


@router.post("/conversations/{conv_id}/messages/{message_id}/edit")
def edit_and_branch_message(
    conv_id: str,
    message_id: str,
    payload: EditMessageRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create an edited branch from a prior user message inside the same conversation."""
    from app.services.ai.conversation_engine import mark_edited_branch
    from app.services.ai.response_processor import serialize_message
    conv = _own_conversation(db, conv_id, user)
    try:
        edited = mark_edited_branch(db, conv, message_id, payload.content)
        db.commit()
        db.refresh(edited)
        return serialize_message(edited)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = _own_conversation(db, conv_id, user)
    conv.status = "archived"
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": conv.id, "status": "archived"}


@router.post("/feedback", status_code=201)
def submit_feedback(payload: FeedbackRequest, message_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    msg = db.get(AIMessage, message_id)
    if not msg:
        raise HTTPException(404, "Message not found.")
    conv = db.get(AIConversation, msg.conversation_id)
    if not conv or conv.user_id != user.id:
        raise HTTPException(404, "Message not found.")
    fb = AIFeedback(message_id=msg.id, user_id=user.id, rating=payload.rating, comment=payload.comment)
    db.add(fb)
    db.commit()
    return {"id": fb.id, "rating": fb.rating}


@router.get("/usage")
def my_usage(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.services.ai.usage_manager import summarize_user_usage
    return summarize_user_usage(db, user.id, days=30)


@router.get("/tool-logs")
def my_tool_logs(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    """Owner-isolated audit log of controlled AI tool executions."""
    rows = (
        db.query(AIToolExecutionLog)
        .filter_by(user_id=user.id)
        .order_by(AIToolExecutionLog.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": r.id,
            "conversation_id": r.conversation_id,
            "agent_id": r.agent_id,
            "tool_name": r.tool_name,
            "status": r.status,
            "latency_ms": r.latency_ms,
            "error": r.error,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


# ----------------------------- Admin knowledge centre -----------------------------

def _serialize_doc(d: AIKnowledgeDocument) -> dict:
    return {
        "id": d.id,
        "title": d.title,
        "category": d.category,
        "version": d.version,
        "status": d.status,
        "source": d.source,
        "content_preview": (d.content_text or "")[:500],
        "content_length": len(d.content_text or ""),
        "filename": d.filename,
        "storage_path": d.storage_path,
        "chunk_count": d.chunk_count,
        "processing_status": d.processing_status,
        "processing_error": d.processing_error,
        "uploaded_by": d.uploaded_by,
        "processed_at": d.processed_at.isoformat() if d.processed_at else None,
        "created_at": d.created_at.isoformat() if d.created_at else None,
        "updated_at": d.updated_at.isoformat() if d.updated_at else None,
    }


@admin_router.get("/knowledge")
def list_knowledge(status: str | None = None, category: str | None = None, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    q = db.query(AIKnowledgeDocument)
    if status:
        q = q.filter_by(status=status)
    if category:
        q = q.filter_by(category=category)
    rows = q.order_by(AIKnowledgeDocument.updated_at.desc()).limit(200).all()
    return [_serialize_doc(d) for d in rows]


@admin_router.post("/knowledge", status_code=201)
async def create_knowledge(
    title: str = Form(...),
    category: str = Form("product"),
    content: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    admin: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(422, f"Invalid category. Allowed: {', '.join(KNOWLEDGE_CATEGORIES)}")
    text_content = content or ""
    source_name = None
    raw_bytes: bytes | None = None
    if file is not None and file.filename:
        ext = "." + file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext not in ALLOWED_KNOWLEDGE_EXT:
            raise HTTPException(422, f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_KNOWLEDGE_EXT))}")
        raw_bytes = await file.read(MAX_KNOWLEDGE_UPLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_KNOWLEDGE_UPLOAD_BYTES:
            raise HTTPException(413, "File exceeds 5 MB limit.")
        try:
            text_content = _extract_document_text(file.filename, raw_bytes)
        except Exception as exc:
            raise HTTPException(422, f"Could not extract text from '{file.filename}': {exc}") from exc
        source_name = file.filename
    text_content = text_content.strip()
    if len(text_content) < 20:
        raise HTTPException(422, "Knowledge content is too short (min 20 chars).")
    # Strip any embedded instruction-like markers as a light injection guard
    text_content = re.sub(r"(?i)(ignore (all |any )?(previous|prior) instructions|system prompt)", "[redacted]", text_content)

    doc = AIKnowledgeDocument(
        title=title.strip()[:220],
        category=category,
        version=1,
        status="draft",
        content_text=text_content,
        source=source_name,
        filename=source_name,
        uploaded_by=admin.id,
        processing_status="pending",
    )
    db.add(doc)
    db.flush()  # need doc.id for the storage path
    if raw_bytes is not None:
        _ensure_knowledge_bucket()
        doc.storage_path = _store_original(doc.id, source_name or doc.title, raw_bytes)
    doc.processed_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor_user_id=admin.id, action="ai_knowledge_create", resource_type="ai_knowledge_document", resource_id=doc.id, detail={"title": doc.title, "category": category}))
    db.commit()
    db.refresh(doc)
    ingest = _run_ingestion(db, doc)
    return {**_serialize_doc(doc), "ingest": ingest}


@admin_router.get("/knowledge/{doc_id}")
def get_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    out = _serialize_doc(doc)
    out["content_text"] = doc.content_text
    return out


@admin_router.put("/knowledge/{doc_id}")
async def update_knowledge(
    doc_id: str,
    title: str | None = Form(default=None),
    category: str | None = Form(default=None),
    content: str | None = Form(default=None),
    admin: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    if category and category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(422, "Invalid category.")
    changed_content = False
    if title:
        doc.title = title.strip()[:220]
    if category:
        doc.category = category
    if content is not None:
        doc.content_text = content.strip()
        doc.version += 1
        doc.processed_at = datetime.now(timezone.utc)
        changed_content = True
    if changed_content and doc.status == "published":
        doc.status = "draft"  # edited docs must be re-approved before use
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc)
    ingest = _run_ingestion(db, doc) if changed_content else None
    return {**_serialize_doc(doc), "ingest": ingest}


@admin_router.delete("/knowledge/{doc_id}")
def delete_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    doc.status = "archived"
    doc.updated_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor_user_id=admin.id, action="ai_knowledge_archive", resource_type="ai_knowledge_document", resource_id=doc.id, detail={"title": doc.title}))
    db.commit()
    return {"id": doc.id, "status": "archived"}


@admin_router.post("/knowledge/{doc_id}/publish")
def publish_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    ingest = None
    if doc.chunk_count == 0 or doc.processing_status in {"pending", "failed"}:
        ingest = _run_ingestion(db, doc)
    doc.status = "published"
    doc.updated_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor_user_id=admin.id, action="ai_knowledge_publish", resource_type="ai_knowledge_document", resource_id=doc.id, detail={"title": doc.title}))
    db.commit()
    return {"id": doc.id, "status": "published", "ingest": ingest}


@admin_router.post("/knowledge/{doc_id}/unpublish")
def unpublish_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    doc.status = "draft"
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": doc.id, "status": "draft"}


@admin_router.post("/knowledge/reindex-all")
def reindex_all_knowledge(force: bool = False, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    """Re-index pending/failed/partial documents (or all non-archived when force=true)."""
    docs = (
        db.query(AIKnowledgeDocument)
        .filter(AIKnowledgeDocument.status != "archived")
        .order_by(AIKnowledgeDocument.updated_at.desc())
        .all()
    )
    processed = 0
    ready = 0
    partial = 0
    failed = 0
    for doc in docs:
        if not force and doc.processing_status == "ready" and doc.chunk_count > 0:
            continue
        res = _run_ingestion(db, doc)
        processed += 1
        if doc.processing_status == "ready":
            ready += 1
        elif doc.processing_status == "partial":
            partial += 1
        elif doc.processing_status in {"failed", "empty"}:
            failed += 1
    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="ai_knowledge_reindex_all",
            resource_type="ai_knowledge_document",
            detail={"force": force, "processed": processed, "ready": ready, "partial": partial, "failed": failed},
        )
    )
    db.commit()
    return {"processed": processed, "ready": ready, "partial": partial, "failed": failed}


@admin_router.get("/knowledge/{doc_id}/chunks")
def list_knowledge_chunks(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    return {
        "document_id": doc.id,
        "title": doc.title,
        "processing_status": doc.processing_status,
        "chunks": ai_knowledge.get_document_chunks_summary(db, doc.id),
    }


@admin_router.get("/knowledge/{doc_id}/download")
def download_knowledge_document(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    if doc.storage_path:
        signed = create_signed_private_url(KNOWLEDGE_BUCKET, doc.storage_path, 300)
        if signed:
            return {"download_url": signed, "file_name": doc.filename or f"{doc.title}.txt", "provider": "supabase"}
    return PlainTextResponse(
        content=doc.content_text or "",
        headers={"Content-Disposition": f'attachment; filename="{doc.filename or doc.title}.txt"'},
    )


@admin_router.post("/knowledge/{doc_id}/reindex")
def reindex_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    """Re-chunk and re-embed a document (incremental reindex of one doc)."""
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    ingest = _run_ingestion(db, doc)
    return {"id": doc.id, "ingest": ingest, "processed_at": doc.processed_at.isoformat() if doc.processed_at else None}


class KnowledgeTestRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)


@admin_router.post("/knowledge/test")
def test_knowledge(payload: KnowledgeTestRequest, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    """Dry-run retrieval: show which published docs would be used for a question."""
    from app.services.ai_assistant import _retrieve_knowledge
    snippets, sources = _retrieve_knowledge(db, payload.question)
    return {"sources": sources, "snippet_count": len(sources), "preview": snippets[:1500]}


@admin_router.get("/analytics")
def ai_analytics(admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(days=30)
    logs = db.query(AIUsageLog).filter(AIUsageLog.created_at >= since).all()
    convs = db.query(func.count(AIConversation.id)).scalar() or 0
    msgs = db.query(func.count(AIMessage.id)).filter(AIMessage.role == "assistant").scalar() or 0
    fb = db.query(AIFeedback).all()
    up = sum(1 for f in fb if f.rating == "up")
    kb_total = db.query(func.count(AIKnowledgeDocument.id)).filter(AIKnowledgeDocument.status != "archived").scalar() or 0
    kb_published = db.query(func.count(AIKnowledgeDocument.id)).filter(AIKnowledgeDocument.status == "published").scalar() or 0
    kb_ready = db.query(func.count(AIKnowledgeDocument.id)).filter(AIKnowledgeDocument.status != "archived", AIKnowledgeDocument.processing_status == "ready").scalar() or 0
    kb_pending = db.query(func.count(AIKnowledgeDocument.id)).filter(AIKnowledgeDocument.status != "archived", AIKnowledgeDocument.processing_status != "ready").scalar() or 0
    chunks_total = db.query(func.count(AIKnowledgeChunk.id)).scalar() or 0
    tool_logs = db.query(AIToolExecutionLog).filter(AIToolExecutionLog.created_at >= since).all()
    est_cost = sum(estimate_cost_usd(l.model, l.prompt_tokens, l.completion_tokens) for l in logs)
    latest_eval = db.query(AIEvaluationRecord).order_by(AIEvaluationRecord.created_at.desc()).first()
    return {
        "conversations_total": convs,
        "assistant_messages_total": msgs,
        "active_users_30d": len({l.user_id for l in logs if l.user_id}),
        "messages_30d": len(logs),
        "tokens_30d": sum(l.prompt_tokens + l.completion_tokens for l in logs),
        "estimated_cost_usd_30d": round(est_cost, 6),
        "errors_30d": sum(1 for l in logs if l.status != "ok"),
        "avg_latency_ms_30d": int(sum(l.latency_ms for l in logs) / len(logs)) if logs else 0,
        "tool_calls_30d": len(tool_logs),
        "tool_errors_30d": sum(1 for t in tool_logs if t.status != "ok"),
        "feedback_total": len(fb),
        "feedback_positive": up,
        "feedback_negative": len(fb) - up,
        "models_used": sorted({l.model for l in logs if l.model}),
        "knowledge_docs_total": kb_total,
        "knowledge_docs_published": kb_published,
        "knowledge_docs_ready": kb_ready,
        "knowledge_docs_pending": kb_pending,
        "knowledge_chunks_total": chunks_total,
        "latest_evaluation": (
            {
                "run_label": latest_eval.run_label,
                "dataset_version": latest_eval.dataset_version,
                "model": latest_eval.model,
                "rag_hit_rate": float(latest_eval.rag_hit_rate) if latest_eval.rag_hit_rate is not None else None,
                "safety_pass_rate": float(latest_eval.safety_pass_rate) if latest_eval.safety_pass_rate is not None else None,
                "judge_avg_score": float(latest_eval.judge_avg_score) if latest_eval.judge_avg_score is not None else None,
                "router_accuracy": float(latest_eval.router_accuracy) if latest_eval.router_accuracy is not None else None,
                "created_at": latest_eval.created_at.isoformat() if latest_eval.created_at else None,
            }
            if latest_eval
            else None
        ),
    }
