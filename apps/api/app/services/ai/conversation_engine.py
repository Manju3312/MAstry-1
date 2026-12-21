"""Conversation Engine: persistence, search, pagination, editing/branching, and idempotency."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.entities import AIConversation, AIMessage, Profile
from app.services.ai_agents import get_agent_spec
from app.services.ai.response_processor import serialize_message


def get_or_create_conversation(
    db: Session,
    user: Profile,
    conversation_id: str | None,
    roles: list[str],
    agent_id: str = "orchestrator",
) -> AIConversation:
    if conversation_id:
        conv = db.get(AIConversation, conversation_id)
        if conv and conv.user_id == user.id and conv.status == "active":
            return conv
        raise ValueError("Conversation not found.")
    role_ctx = roles[0] if roles else "student"
    spec = get_agent_spec(agent_id)
    conv = AIConversation(
        user_id=user.id,
        role_context=role_ctx,
        agent_id=spec.id,
        title="New conversation",
    )
    db.add(conv)
    db.flush()
    return conv


def list_conversations(
    db: Session,
    user: Profile,
    *,
    query: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[dict[str, Any]]:
    q = db.query(AIConversation).filter_by(user_id=user.id, status="active")
    clean_q = (query or "").strip()
    if clean_q:
        like = f"%{clean_q}%"
        q = q.filter(AIConversation.title.ilike(like))
    rows = (
        q.order_by(AIConversation.updated_at.desc())
        .offset(max(0, offset))
        .limit(max(1, min(limit, 100)))
        .all()
    )
    return [serialize_conversation(db, c) for c in rows]


def get_messages_page(
    db: Session,
    conv: AIConversation,
    *,
    limit: int = 50,
    offset: int = 0,
) -> dict[str, Any]:
    total = db.query(AIMessage).filter_by(conversation_id=conv.id).count()
    rows = (
        db.query(AIMessage)
        .filter_by(conversation_id=conv.id)
        .order_by(AIMessage.created_at.asc())
        .offset(max(0, offset))
        .limit(max(1, min(limit, 100)))
        .all()
    )
    return {
        "conversation_id": conv.id,
        "total": total,
        "offset": max(0, offset),
        "limit": max(1, min(limit, 100)),
        "items": [serialize_message(r) for r in rows],
    }


def find_existing_response(db: Session, conv_id: str, request_id: str | None) -> AIMessage | None:
    """Idempotency lookup: avoid duplicating assistant messages on client retry."""
    if not request_id:
        return None
    return (
        db.query(AIMessage)
        .filter_by(conversation_id=conv_id, request_id=request_id, role="assistant")
        .first()
    )


def mark_edited_branch(
    db: Session,
    conv: AIConversation,
    message_id: str,
    new_content: str,
) -> AIMessage:
    """Validate ownership and prepare an edited user message branching from the original."""
    original = db.get(AIMessage, message_id)
    if not original or original.conversation_id != conv.id or original.role != "user":
        raise ValueError("User message not found in this conversation.")
    edited = AIMessage(
        conversation_id=conv.id,
        parent_message_id=original.id,
        role="user",
        agent_id=original.agent_id,
        content=new_content.strip(),
        status="complete",
    )
    db.add(edited)
    conv.updated_at = datetime.now(timezone.utc)
    db.flush()
    return edited


def serialize_conversation(db: Session, conv: AIConversation, include_messages: bool = False) -> dict[str, Any]:
    last_msg = (
        db.query(AIMessage)
        .filter_by(conversation_id=conv.id)
        .order_by(AIMessage.created_at.desc())
        .first()
    )
    out: dict[str, Any] = {
        "id": conv.id,
        "title": conv.title,
        "role_context": conv.role_context,
        "agent_id": conv.agent_id or "orchestrator",
        "summary": conv.summary,
        "status": conv.status,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "last_message": serialize_message(last_msg) if last_msg else None,
    }
    if include_messages:
        rows = (
            db.query(AIMessage)
            .filter_by(conversation_id=conv.id)
            .order_by(AIMessage.created_at.asc())
            .all()
        )
        out["messages"] = [serialize_message(r) for r in rows]
    return out
