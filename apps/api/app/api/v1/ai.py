"""MAstry AI assistant API: chat, conversation history, feedback, usage,
and the admin knowledge centre."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, require_roles
from app.core.database import get_db
from app.models.entities import (
    AIConversation,
    AIFeedback,
    AIKnowledgeDocument,
    AIMessage,
    AIUsageLog,
    AuditLog,
    Profile,
)
from app.services import ai_assistant
from app.services.ai_assistant import KNOWLEDGE_CATEGORIES, orchestrate_chat, serialize_conversation

router = APIRouter(prefix="/ai", tags=["ai"])
admin_router = APIRouter(prefix="/admin/ai", tags=["admin-ai"])

MAX_KNOWLEDGE_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_KNOWLEDGE_EXT = {".txt", ".md", ".markdown", ".csv", ".json", ".pdf", ".docx"}


def _extract_document_text(filename: str, raw: bytes) -> str:
    """Extract plain text from supported document types."""
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext == ".pdf":
        import pymupdf
        with pymupdf.open(stream=raw, filetype="pdf") as doc:
            return "\n\n".join(page.get_text() for page in doc[:50])  # cap at 50 pages
    if ext == ".docx":
        import docx
        document = docx.Document(__import__("io").BytesIO(raw))
        return "\n".join(p.text for p in document.paragraphs if p.text.strip())
    return raw.decode("utf-8", errors="replace")


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None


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
        return orchestrate_chat(db, user, payload.message.strip(), payload.conversation_id)
    except PermissionError as exc:
        raise HTTPException(429, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.post("/chat/stream")
def ai_chat_stream(payload: ChatRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    """Server-Sent Events stream of the assistant reply."""
    def events():
        for ev in ai_assistant.stream_chat(db, user, payload.message.strip(), payload.conversation_id):
            yield f"data: {json.dumps(ev)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/conversations")
def list_conversations(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(AIConversation)
        .filter_by(user_id=user.id, status="active")
        .order_by(AIConversation.updated_at.desc())
        .limit(50)
        .all()
    )
    return [serialize_conversation(db, c) for c in rows]


@router.get("/conversations/{conv_id}")
def get_conversation(conv_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = _own_conversation(db, conv_id, user)
    return serialize_conversation(db, conv, include_messages=True)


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
    since = datetime.now(timezone.utc) - timedelta(days=30)
    rows = db.query(AIUsageLog).filter(AIUsageLog.user_id == user.id, AIUsageLog.created_at >= since).all()
    return {
        "messages_30d": len(rows),
        "tokens_30d": sum(r.prompt_tokens + r.completion_tokens for r in rows),
        "errors_30d": sum(1 for r in rows if r.status != "ok"),
    }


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
    if file is not None and file.filename:
        ext = "." + file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext not in ALLOWED_KNOWLEDGE_EXT:
            raise HTTPException(422, f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_KNOWLEDGE_EXT))}")
        raw = await file.read(MAX_KNOWLEDGE_UPLOAD_BYTES + 1)
        if len(raw) > MAX_KNOWLEDGE_UPLOAD_BYTES:
            raise HTTPException(413, "File exceeds 5 MB limit.")
        try:
            text_content = _extract_document_text(file.filename, raw)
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
        uploaded_by=admin.id,
        processed_at=datetime.now(timezone.utc),
    )
    db.add(doc)
    db.add(AuditLog(actor_user_id=admin.id, action="ai_knowledge_create", resource_type="ai_knowledge_document", resource_id=None, detail={"title": doc.title, "category": category}))
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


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
    return _serialize_doc(doc)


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
    doc.status = "published"
    doc.updated_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor_user_id=admin.id, action="ai_knowledge_publish", resource_type="ai_knowledge_document", resource_id=doc.id, detail={"title": doc.title}))
    db.commit()
    return {"id": doc.id, "status": "published"}


@admin_router.post("/knowledge/{doc_id}/unpublish")
def unpublish_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    doc.status = "draft"
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": doc.id, "status": "draft"}


@admin_router.post("/knowledge/{doc_id}/reindex")
def reindex_knowledge(doc_id: str, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    """Retrieval is computed at query time, so 'reindex' just re-stamps processing."""
    doc = db.get(AIKnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    doc.processed_at = datetime.now(timezone.utc)
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": doc.id, "processed_at": doc.processed_at.isoformat()}


class KnowledgeTestRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)


@admin_router.post("/knowledge/test")
def test_knowledge(payload: KnowledgeTestRequest, admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    """Dry-run retrieval: show which published docs would be used for a question."""
    snippets, sources = ai_assistant._retrieve_knowledge(db, payload.question)
    return {"sources": sources, "snippet_count": len(sources), "preview": snippets[:1500]}


@admin_router.get("/analytics")
def ai_analytics(admin: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(days=30)
    logs = db.query(AIUsageLog).filter(AIUsageLog.created_at >= since).all()
    convs = db.query(func.count(AIConversation.id)).scalar() or 0
    msgs = db.query(func.count(AIMessage.id)).filter(AIMessage.role == "assistant").scalar() or 0
    fb = db.query(AIFeedback).all()
    up = sum(1 for f in fb if f.rating == "up")
    return {
        "conversations_total": convs,
        "assistant_messages_total": msgs,
        "active_users_30d": len({l.user_id for l in logs if l.user_id}),
        "messages_30d": len(logs),
        "tokens_30d": sum(l.prompt_tokens + l.completion_tokens for l in logs),
        "errors_30d": sum(1 for l in logs if l.status != "ok"),
        "avg_latency_ms_30d": int(sum(l.latency_ms for l in logs) / len(logs)) if logs else 0,
        "feedback_total": len(fb),
        "feedback_positive": up,
        "feedback_negative": len(fb) - up,
        "models_used": sorted({l.model for l in logs if l.model}),
    }
