"""Response Processor: secret redaction, output validation, and canonical serialization."""
from __future__ import annotations

from typing import Any

from app.models.entities import AIMessage
from app.services.ai.safety_engine import redact_secrets
from app.services.ai_agents import get_agent_spec


def clean_assistant_text(raw_text: str) -> str:
    return redact_secrets((raw_text or "").strip())


def serialize_message(m: AIMessage) -> dict[str, Any]:
    spec = get_agent_spec(m.agent_id) if m.agent_id else None
    return {
        "id": m.id,
        "parent_message_id": getattr(m, "parent_message_id", None),
        "request_id": getattr(m, "request_id", None),
        "role": m.role,
        "agent_id": m.agent_id,
        "agent_name": spec.name if spec else None,
        "content": m.content,
        "sources": m.sources_json or [],
        "model": m.model,
        "prompt_tokens": int(m.prompt_tokens or 0),
        "completion_tokens": int(m.completion_tokens or 0),
        "latency_ms": int(m.latency_ms or 0),
        "status": getattr(m, "status", "complete") or "complete",
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }
