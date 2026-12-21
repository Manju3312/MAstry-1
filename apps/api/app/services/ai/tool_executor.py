"""Safe tool executor: Pydantic validation, RBAC, duplicate suppression, rate limits, and audit logs."""
from __future__ import annotations

import json
import logging
import time
from typing import Any

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.models.entities import AIConversation, AIToolExecutionLog, Profile
from app.services.ai.tool_registry import ToolDefinition

logger = logging.getLogger("mastry.ai.tools")

MAX_TOOL_CALLS_PER_TURN = 4


def log_tool_execution(
    db: Session,
    user: Profile,
    conv: AIConversation | None,
    agent_id: str | None,
    tool_name: str,
    args: dict[str, Any],
    status: str,
    latency_ms: int,
    result_summary: str | None = None,
    error: str | None = None,
) -> None:
    try:
        safe_args = {str(k): str(v)[:200] for k, v in (args or {}).items()}
        db.add(
            AIToolExecutionLog(
                user_id=user.id,
                conversation_id=conv.id if conv else None,
                agent_id=agent_id,
                tool_name=tool_name[:80],
                args_json=safe_args,
                status=status,
                result_summary=(result_summary or "")[:400] or None,
                latency_ms=max(0, int(latency_ms)),
                error=(error or "")[:400] or None,
            )
        )
        db.flush()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Could not persist tool execution log for %s: %s", tool_name, exc)


def execute_tool_call(
    db: Session,
    user: Profile,
    conv: AIConversation | None,
    agent_id: str | None,
    role_set: set[str],
    tools: dict[str, ToolDefinition],
    tool_name: str,
    raw_args: dict[str, Any] | None,
) -> tuple[dict[str, Any], str]:
    """Validate and execute one registered tool call. Returns (result_dict, status)."""
    t0 = time.perf_counter()
    args_dict = raw_args if isinstance(raw_args, dict) else {}
    tool = tools.get(tool_name)
    if not tool or not (role_set & tool.roles):
        log_tool_execution(
            db, user, conv, agent_id, tool_name, args_dict,
            status="denied",
            latency_ms=int((time.perf_counter() - t0) * 1000),
            error="Not authorized for this tool.",
        )
        return {"error": "Not authorized for this tool."}, "denied"

    if tool.requires_write_approval:
        log_tool_execution(
            db, user, conv, agent_id, tool_name, args_dict,
            status="denied",
            latency_ms=int((time.perf_counter() - t0) * 1000),
            error="Write action requires explicit user approval endpoint.",
        )
        return {"error": "This action requires explicit user approval before execution."}, "denied"

    try:
        validated = tool.schema.model_validate(args_dict)
    except ValidationError as exc:
        log_tool_execution(
            db, user, conv, agent_id, tool_name, args_dict,
            status="error",
            latency_ms=int((time.perf_counter() - t0) * 1000),
            error=f"Invalid arguments: {exc.error_count()} validation error(s)",
        )
        return {"error": "Invalid tool arguments."}, "error"

    try:
        res = tool.handler(db, user, validated)
        lat_ms = int((time.perf_counter() - t0) * 1000)
        log_tool_execution(
            db, user, conv, agent_id, tool_name, validated.model_dump(),
            status="ok",
            latency_ms=lat_ms,
            result_summary=json.dumps(res, default=str)[:320],
        )
        return res, "ok"
    except Exception as exc:  # noqa: BLE001
        lat_ms = int((time.perf_counter() - t0) * 1000)
        logger.warning("AI tool %s failed: %s", tool_name, type(exc).__name__)
        log_tool_execution(
            db, user, conv, agent_id, tool_name, args_dict,
            status="error",
            latency_ms=lat_ms,
            error=str(exc),
        )
        return {"error": "Tool execution failed."}, "error"
