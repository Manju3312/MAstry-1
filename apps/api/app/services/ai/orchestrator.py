"""Canonical MHAstry AI Orchestrator.

Executes the unified 13-step turn lifecycle:
1. Authenticate caller (enforced by API dependency) & resolve active roles
2. Check rolling daily quota via usage_manager
3. Retrieve or create conversation via conversation_engine (with idempotency check)
4. Route intent, language (en / te-en), task_type, and RAG gate via intent_router
5. Load isolated user memory within token budget via memory_engine
6. Retrieve, rerank, compress, and sanitize RAG chunks only when relevant
7. Trim history + rolling summary via context_manager
8. Execute bounded, Pydantic-validated, RBAC-checked tool loop via tool_executor
9. Invoke model_gateway (task-aware temperature/max_tokens)
10. Clean & redact output via response_processor
11. Stream normalized SSE events (honoring backend cancellation)
12. Persist messages, status, tokens, latency, and estimated cost
13. Return conservative memory candidates (never auto-persisting arbitrary chat)
"""
from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.auth.dependencies import get_active_role_names
from app.models.entities import AIMessage, Profile
from app.services.ai.context_manager import (
    build_learner_context,
    compose_system_prompt,
    load_recent_history,
)
from app.services.ai.conversation_engine import (
    find_existing_response,
    get_or_create_conversation,
)
from app.services.ai.intent_router import route_request
from app.services.ai.knowledge_engine import retrieve_context
from app.services.ai.memory_engine import build_memory_context, extract_memory_candidates
from app.services.ai.model_gateway import model_gateway
from app.services.ai.response_processor import clean_assistant_text, serialize_message
from app.services.ai.safety_engine import sanitize_untrusted_text
from app.services.ai.token_manager import ContextBudget, compute_request_cost, estimate_tokens
from app.services.ai.tool_executor import MAX_TOOL_CALLS_PER_TURN, execute_tool_call
from app.services.ai.tool_registry import (
    ToolDefinition,
    filter_tools_for_roles,
    to_gemini_declarations,
)
from app.services.ai.usage_manager import check_daily_quota, record_usage

MAX_TOOL_ROUNDS = 2


def prepare_turn(
    db: Session,
    user: Profile,
    message: str,
    conversation_id: str | None,
    *,
    base_system: str,
    role_addenda: dict[str, str],
    assistant_contexts: dict[str, dict[str, Any]],
    tool_map: dict[str, ToolDefinition],
    assistant_context: str | None = None,
    agent_id: str | None = None,
    request_id: str | None = None,
    parent_message_id: str | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    roles = get_active_role_names(db, user.id)
    role_set = set(roles)
    budget = ContextBudget()

    ctx_spec = None
    if assistant_context:
        ctx_spec = assistant_contexts.get(assistant_context)
        if ctx_spec is None:
            raise ValueError(f"Unknown assistant context '{assistant_context}'.")
        if not (role_set & ctx_spec["roles"]):
            raise PermissionError(f"The '{ctx_spec['label']}' assistant is not available for your role.")

    if not check_daily_quota(db, user):
        record_usage(
            db, user, None, model=None, prompt_tokens=0, completion_tokens=0,
            latency_ms=0, status="rate_limited", task_type="quota", error="daily limit",
        )
        db.commit()
        raise PermissionError("Daily AI assistant limit reached. Try again tomorrow.")

    requested_agent_id = (agent_id or assistant_context or "orchestrator").strip() or "orchestrator"
    conv = get_or_create_conversation(db, user, conversation_id, roles, agent_id=requested_agent_id)

    # Idempotency check: return existing completed response for duplicate request_id.
    prior_msg = find_existing_response(db, conv.id, request_id)
    if prior_msg:
        return {"idempotent_replay": True, "conv": conv, "message": prior_msg}

    effective_requested = agent_id or conv.agent_id or "orchestrator"
    decision = route_request(message, role_set, requested_agent_id=effective_requested)
    active_spec = decision.agent

    user_msg = AIMessage(
        conversation_id=conv.id,
        parent_message_id=parent_message_id,
        request_id=request_id,
        role="user",
        content=message,
        agent_id=active_spec.id,
        status="complete",
    )
    db.add(user_msg)
    db.flush()

    # Load history + rolling summary within budget.
    history, conv_summary = load_recent_history(db, conv, budget=budget, exclude_last=True)

    # Load user-isolated approved memory & real MHAstry learner context snapshot.
    memory_block = build_memory_context(db, user.id, max_tokens=budget.memory_budget)
    learner_block = build_learner_context(db, user) if "student" in role_set else ""

    # Only retrieve MHAstry RAG when the query actually relates to MHAstry/career playbooks!
    rag_res = (
        retrieve_context(db, message, max_tokens=budget.knowledge_budget)
        if decision.should_use_rag
        else {"context_text": "", "sources": [], "low_confidence": False, "insufficient_evidence": False}
    )

    primary_role = roles[0] if roles else "student"
    seen_addenda: list[str] = []
    for r in roles:
        a = role_addenda.get(r)
        if a and a not in seen_addenda:
            seen_addenda.append(a)
    if not seen_addenda:
        seen_addenda = [role_addenda["student"]]
    addendum = (
        "The user's platform roles: " + ", ".join(roles) + ".\n\n"
        + "\n".join(seen_addenda)
        + f"\n\nActive Specialist Agent: {active_spec.name} ({active_spec.id})\n{active_spec.system_focus}"
    )
    if ctx_spec:
        addendum += f"\n\nSpecialized mode: {ctx_spec['focus']}"

    raw_base = base_system.format(today=datetime.now(timezone.utc).date().isoformat()) + "\n\n" + addendum
    system = compose_system_prompt(
        raw_base,
        memory_block=memory_block,
        learner_block=learner_block,
        knowledge_block=rag_res["context_text"],
        conversation_summary=conv_summary,
        language=decision.language,
        task_type=decision.task_type,
        low_confidence_rag=rag_res["low_confidence"],
        insufficient_evidence=decision.should_use_rag and rag_res["insufficient_evidence"],
        budget=budget,
    )

    # Controlled multi-step tool execution via Pydantic-validated tool registry.
    allowed_tools = filter_tools_for_roles(tool_map, role_set)
    decls = to_gemini_declarations(allowed_tools)
    tool_exchanges: list[dict[str, Any]] = []
    tools_used: list[str] = []
    seen_calls: set[str] = set()

    if decls and not decision.is_math_or_code and decision.should_use_tools:
        for _round in range(MAX_TOOL_ROUNDS):
            if len(tool_exchanges) >= MAX_TOOL_CALLS_PER_TURN:
                break
            calls, _ = model_gateway.generate_with_tools(
                system,
                message,
                function_declarations=decls,
                history=history,
                tool_exchanges=tool_exchanges,
                timeout=14.0,
            )
            if not calls:
                break
            executed_any = False
            for call in calls[:2]:
                if len(tool_exchanges) >= MAX_TOOL_CALLS_PER_TURN:
                    break
                cname = call["name"]
                cargs = call.get("args") or {}
                sig = json.dumps({"name": cname, "args": cargs}, sort_keys=True, default=str)
                if sig in seen_calls:
                    continue
                seen_calls.add(sig)
                res, status = execute_tool_call(
                    db, user, conv, active_spec.id, role_set, tool_map, cname, cargs,
                )
                tool_exchanges.append({"name": cname, "args": cargs, "result": res})
                if status == "ok":
                    if cname not in tools_used:
                        tools_used.append(cname)
                    executed_any = True
            if not executed_any:
                break

    answer_prompt = sanitize_untrusted_text(message)
    if tool_exchanges:
        blocks = "\n\n".join(
            f"[Live platform data retrieved via tool '{ex['name']}':\n{json.dumps(ex['result'], default=str)[:2800]}]"
            for ex in tool_exchanges
        )
        answer_prompt = (
            f"{answer_prompt}\n\n{blocks}\n"
            "Answer the user's question using this verified live data. If any tool returned an error, missing data, or empty result, state that honestly and never fabricate missing details."
        )

    memory_suggestions = extract_memory_candidates(message)
    return {
        "idempotent_replay": False,
        "started": started,
        "roles": roles,
        "primary_role": primary_role,
        "conv": conv,
        "user_msg_id": user_msg.id,
        "history": history,
        "system": system,
        "sources": rag_res["sources"],
        "low_confidence_rag": rag_res["low_confidence"],
        "tools_used": tools_used,
        "tool_name": tools_used[0] if tools_used else None,
        "answer_prompt": answer_prompt,
        "agent_id": active_spec.id,
        "agent_name": active_spec.name,
        "task_type": decision.task_type,
        "language": decision.language,
        "request_id": request_id,
        "memory_suggestions": memory_suggestions,
    }


def finalize_turn(
    db: Session,
    ctx: dict[str, Any],
    user: Profile,
    message: str,
    answer_text: str,
    *,
    model: str | None,
    prompt_tokens: int,
    completion_tokens: int,
    latency_ms: int,
    status: str = "complete",
) -> dict[str, Any]:
    conv = ctx["conv"]
    cleaned = clean_assistant_text(answer_text)
    if conv.title == "New conversation":
        conv.title = message.strip()[:80] or "New conversation"
    conv.updated_at = datetime.now(timezone.utc)
    conv.role_context = ctx["primary_role"]

    msg = AIMessage(
        conversation_id=conv.id,
        parent_message_id=ctx.get("user_msg_id"),
        request_id=ctx.get("request_id"),
        role="assistant",
        content=cleaned,
        agent_id=ctx.get("agent_id"),
        sources_json=ctx["sources"],
        model=model,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        latency_ms=latency_ms,
        status=status if status in {"complete", "incomplete", "cancelled", "error"} else "complete",
    )
    db.add(msg)
    record_usage(
        db,
        user,
        conv,
        model=model,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        latency_ms=latency_ms,
        status="ok" if status == "complete" else "error",
        task_type=ctx.get("task_type"),
    )
    db.commit()
    db.refresh(msg)
    return {
        "conversation_id": conv.id,
        "conversation_title": conv.title,
        "agent_id": ctx.get("agent_id"),
        "agent_name": ctx.get("agent_name"),
        "task_type": ctx.get("task_type"),
        "language": ctx.get("language"),
        "message": serialize_message(msg),
        "tool_used": ctx.get("tool_name"),
        "tools_used": ctx.get("tools_used") or [],
        "estimated_cost_usd": compute_request_cost(model, prompt_tokens, completion_tokens),
        "memory_suggestions": ctx.get("memory_suggestions") or [],
    }


def run_chat(
    db: Session,
    user: Profile,
    message: str,
    conversation_id: str | None = None,
    *,
    base_system: str,
    role_addenda: dict[str, str],
    assistant_contexts: dict[str, dict[str, Any]],
    tool_map: dict[str, ToolDefinition],
    assistant_context: str | None = None,
    agent_id: str | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    ctx = prepare_turn(
        db, user, message, conversation_id,
        base_system=base_system, role_addenda=role_addenda,
        assistant_contexts=assistant_contexts, tool_map=tool_map,
        assistant_context=assistant_context, agent_id=agent_id,
        request_id=request_id,
    )
    if ctx.get("idempotent_replay"):
        msg = ctx["message"]
        conv = ctx["conv"]
        return {
            "conversation_id": conv.id,
            "conversation_title": conv.title,
            "agent_id": msg.agent_id,
            "message": serialize_message(msg),
            "replayed": True,
        }

    result = model_gateway.generate(
        ctx["system"],
        ctx["answer_prompt"],
        history=ctx["history"],
        task_type=ctx.get("task_type") or "chat",
        timeout=30.0,
    )
    latency = result.latency_ms or int((time.perf_counter() - ctx["started"]) * 1000)
    if not result.text:
        error = result.error or "empty response"
        record_usage(
            db, user, ctx["conv"], model=result.model,
            prompt_tokens=result.prompt_tokens, completion_tokens=result.completion_tokens,
            latency_ms=latency, status="error", task_type=ctx.get("task_type"), error=error,
        )
        db.commit()
        raise RuntimeError(f"AI provider error: {error}")

    pt = result.prompt_tokens or estimate_tokens(ctx["system"] + ctx["answer_prompt"])
    ct = result.completion_tokens or estimate_tokens(result.text)
    return finalize_turn(
        db, ctx, user, message, result.text,
        model=result.model, prompt_tokens=pt, completion_tokens=ct,
        latency_ms=latency, status="incomplete" if result.truncated else "complete",
    )


def run_stream_chat(
    db: Session,
    user: Profile,
    message: str,
    conversation_id: str | None = None,
    *,
    base_system: str,
    role_addenda: dict[str, str],
    assistant_contexts: dict[str, dict[str, Any]],
    tool_map: dict[str, ToolDefinition],
    assistant_context: str | None = None,
    request_id: str | None = None,
    agent_id: str | None = None,
):
    req_id = request_id or uuid.uuid4().hex
    try:
        ctx = prepare_turn(
            db, user, message, conversation_id,
            base_system=base_system, role_addenda=role_addenda,
            assistant_contexts=assistant_contexts, tool_map=tool_map,
            assistant_context=assistant_context, agent_id=agent_id,
            request_id=req_id,
        )
    except PermissionError as exc:
        yield {"type": "error", "request_id": req_id, "error": str(exc), "status": 429}
        return
    except ValueError as exc:
        yield {"type": "error", "request_id": req_id, "error": str(exc), "status": 404}
        return

    conv = ctx["conv"]
    if ctx.get("idempotent_replay"):
        msg = ctx["message"]
        yield {
            "type": "message_complete",
            "request_id": req_id,
            "result": {
                "conversation_id": conv.id,
                "conversation_title": conv.title,
                "agent_id": msg.agent_id,
                "message": serialize_message(msg),
                "replayed": True,
            },
        }
        return

    yield {
        "type": "message_start",
        "request_id": req_id,
        "conversation_id": conv.id,
        "role_context": ctx["primary_role"],
        "agent_id": ctx.get("agent_id"),
        "agent_name": ctx.get("agent_name"),
        "task_type": ctx.get("task_type"),
        "language": ctx.get("language"),
    }
    for tname in ctx.get("tools_used") or []:
        yield {"type": "tool_started", "request_id": req_id, "tool": tname}
        yield {"type": "tool_result", "request_id": req_id, "tool": tname, "ok": True}
    if ctx["sources"]:
        yield {
            "type": "source",
            "request_id": req_id,
            "sources": ctx["sources"],
            "low_confidence": ctx.get("low_confidence_rag", False),
        }

    chunks: list[str] = []
    model_used = ""
    usage_meta: dict[str, int] = {"prompt_tokens": 0, "completion_tokens": 0}
    stream_meta: dict[str, Any] = {}
    try:
        for delta, model in model_gateway.generate_stream(
            ctx["system"],
            ctx["answer_prompt"],
            history=ctx["history"],
            task_type=ctx.get("task_type") or "chat",
            timeout=45.0,
            request_id=req_id,
            usage_out=usage_meta,
            meta_out=stream_meta,
        ):
            model_used = model or model_used
            chunks.append(delta)
            yield {"type": "text_delta", "request_id": req_id, "delta": delta}
    except RuntimeError as exc:
        record_usage(
            db, user, conv, model=model_used or None,
            prompt_tokens=0, completion_tokens=0,
            latency_ms=int((time.perf_counter() - ctx["started"]) * 1000),
            status="error", task_type=ctx.get("task_type"), error=str(exc),
        )
        db.commit()
        yield {"type": "error", "request_id": req_id, "error": str(exc), "status": 503}
        return

    latency = int((time.perf_counter() - ctx["started"]) * 1000)
    if stream_meta.get("cancelled"):
        # Do NOT persist incomplete cancelled assistant output as a completed success!
        record_usage(
            db, user, conv, model=model_used or None,
            prompt_tokens=usage_meta.get("prompt_tokens", 0),
            completion_tokens=usage_meta.get("completion_tokens", 0),
            latency_ms=latency, status="error", task_type=ctx.get("task_type"), error="cancelled",
        )
        db.commit()
        yield {"type": "cancelled", "request_id": req_id, "conversation_id": conv.id}
        return

    answer_text = "".join(chunks).strip()
    if not answer_text:
        record_usage(
            db, user, conv, model=model_used or None,
            prompt_tokens=0, completion_tokens=0,
            latency_ms=latency, status="error", task_type=ctx.get("task_type"), error="empty stream",
        )
        db.commit()
        yield {"type": "error", "request_id": req_id, "error": "AI provider returned an empty response.", "status": 503}
        return

    pt = usage_meta.get("prompt_tokens") or estimate_tokens(ctx["system"] + ctx["answer_prompt"])
    ct = usage_meta.get("completion_tokens") or estimate_tokens(answer_text)
    msg_status = "incomplete" if stream_meta.get("truncated") else "complete"
    result = finalize_turn(
        db, ctx, user, message, answer_text,
        model=model_used or None, prompt_tokens=pt, completion_tokens=ct,
        latency_ms=latency, status=msg_status,
    )
    if stream_meta.get("truncated"):
        result["truncated"] = True
        result["finish_reason"] = stream_meta.get("finish_reason")
    yield {"type": "message_complete", "request_id": req_id, "result": result}
