"""AI usage logging, daily quotas, and cost rollup management."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import AIConversation, AIUsageLog, Profile
from app.services.ai.token_manager import compute_request_cost

DAILY_MESSAGE_LIMIT = 300


def check_daily_quota(db: Session, user: Profile, limit: int = DAILY_MESSAGE_LIMIT) -> bool:
    """Return True if the user is within their rolling 24h AI request quota."""
    since = datetime.now(timezone.utc) - timedelta(days=1)
    used = (
        db.query(func.count(AIUsageLog.id))
        .filter(AIUsageLog.user_id == user.id, AIUsageLog.created_at >= since)
        .scalar()
        or 0
    )
    return int(used) < limit


def record_usage(
    db: Session,
    user: Profile,
    conv: AIConversation | None,
    *,
    model: str | None,
    prompt_tokens: int,
    completion_tokens: int,
    latency_ms: int,
    status: str = "ok",
    task_type: str | None = None,
    error: str | None = None,
) -> AIUsageLog:
    est_cost = compute_request_cost(model, prompt_tokens, completion_tokens)
    row = AIUsageLog(
        user_id=user.id,
        conversation_id=conv.id if conv else None,
        model=(model or None),
        task_type=(task_type or "")[:40] or None,
        prompt_tokens=max(0, int(prompt_tokens)),
        completion_tokens=max(0, int(completion_tokens)),
        estimated_cost_usd=est_cost,
        latency_ms=max(0, int(latency_ms)),
        status=status,
        error=(error or "")[:500] or None,
    )
    db.add(row)
    return row


def summarize_user_usage(db: Session, user_id: str, days: int = 30) -> dict[str, Any]:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    rows = (
        db.query(AIUsageLog)
        .filter(AIUsageLog.user_id == user_id, AIUsageLog.created_at >= since)
        .all()
    )
    total_prompt = sum(int(r.prompt_tokens or 0) for r in rows)
    total_completion = sum(int(r.completion_tokens or 0) for r in rows)
    total_cost = sum(
        float(r.estimated_cost_usd or 0) or compute_request_cost(r.model, r.prompt_tokens, r.completion_tokens)
        for r in rows
    )
    by_task: dict[str, int] = {}
    for r in rows:
        t = r.task_type or "chat"
        by_task[t] = by_task.get(t, 0) + 1
    return {
        "messages_30d": len(rows),
        "tokens_30d": total_prompt + total_completion,
        "prompt_tokens_30d": total_prompt,
        "completion_tokens_30d": total_completion,
        "errors_30d": sum(1 for r in rows if r.status != "ok"),
        "estimated_cost_usd_30d": round(total_cost, 6),
        "by_task": by_task,
        "daily_limit": DAILY_MESSAGE_LIMIT,
    }
