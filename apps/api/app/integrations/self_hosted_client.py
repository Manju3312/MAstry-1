"""Self-hosted open-weight LLM runtime client (vLLM / SGLang / Ollama / OpenAI-compatible).

Enables MHAstry Unified AI Engine (M-UAE) to run 100% on MHAstry-controlled GPU
infrastructure with ZERO mandatory dependency on external paid LLM APIs.

Configuration (environment variables):
- SELF_HOSTED_LLM_BASE_URL  e.g. http://127.0.0.1:8000/v1 (vLLM) or http://127.0.0.1:11434/v1 (Ollama)
- SELF_HOSTED_LLM_MODEL     e.g. Qwen/Qwen2.5-14B-Instruct (Apache-2.0)
- SELF_HOSTED_LLM_API_KEY   optional bearer token for internal auth gateway
"""
from __future__ import annotations

import json as _json
import logging
import time
from typing import Any

import httpx

from app.core.config import settings
from app.integrations.gemini import GeminiResult

logger = logging.getLogger("mastry.self_hosted")


def self_hosted_base_url() -> str:
    return (getattr(settings, "self_hosted_llm_base_url", "") or "").strip().rstrip("/")


def self_hosted_model() -> str:
    return (getattr(settings, "self_hosted_llm_model", "") or "Qwen/Qwen2.5-14B-Instruct").strip()


def self_hosted_configured() -> bool:
    return bool(self_hosted_base_url())


def _headers() -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    token = (getattr(settings, "self_hosted_llm_api_key", "") or "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _build_messages(
    system_prompt: str,
    user_prompt: str,
    history: list[dict[str, str]] | None = None,
) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    for msg in (history or [])[-12:]:
        role = "assistant" if msg.get("role") == "assistant" else "user"
        content = (msg.get("content") or "").strip()
        if content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": user_prompt})
    return messages


def _normalize_schema(schema: Any) -> Any:
    if isinstance(schema, dict):
        return {k: (v.lower() if k == "type" and isinstance(v, str) else _normalize_schema(v)) for k, v in schema.items()}
    if isinstance(schema, list):
        return [_normalize_schema(x) for x in schema]
    return schema


def _parse_json(raw_text: str) -> dict[str, Any] | None:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        d = _json.loads(cleaned)
        return d if isinstance(d, dict) else None
    except Exception:
        s, e = cleaned.find("{"), cleaned.rfind("}")
        if s != -1 and e > s:
            try:
                d = _json.loads(cleaned[s : e + 1])
                return d if isinstance(d, dict) else None
            except Exception:
                return None
        return None


def probe_self_hosted_health(timeout: float = 3.0) -> dict[str, Any]:
    """Safely probe the configured self-hosted OpenAI-compatible runtime (/models)."""
    base = self_hosted_base_url()
    if not base:
        return {"configured": False, "reachable": False, "model": self_hosted_model(), "models_available": []}
    try:
        resp = httpx.get(f"{base}/models", headers=_headers(), timeout=timeout)
        if resp.status_code != 200:
            return {"configured": True, "reachable": False, "status_code": resp.status_code, "model": self_hosted_model(), "models_available": []}
        data = resp.json()
        available = [m.get("id") for m in (data.get("data") or []) if isinstance(m, dict) and m.get("id")]
        return {"configured": True, "reachable": True, "model": self_hosted_model(), "models_available": available[:20]}
    except Exception as exc:
        return {"configured": True, "reachable": False, "error": type(exc).__name__, "model": self_hosted_model(), "models_available": []}


def self_hosted_generate(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 60.0,
    preferred_models: list[str] | None = None,
) -> GeminiResult:
    started = time.perf_counter()
    base = self_hosted_base_url()
    if not base:
        return GeminiResult(text="", model="", error="SELF_HOSTED_LLM_BASE_URL is not configured.", error_category="config")

    model = (preferred_models[0] if preferred_models else "") or self_hosted_model()
    payload = {
        "model": model,
        "messages": _build_messages(system_prompt, user_prompt, history),
        "temperature": temperature,
        "max_tokens": max(256, max_output_tokens),
    }
    try:
        resp = httpx.post(f"{base}/chat/completions", headers=_headers(), json=payload, timeout=timeout)
        if resp.status_code >= 400:
            return GeminiResult(
                text="", model=model, latency_ms=int((time.perf_counter() - started) * 1000),
                attempts=1, error=f"self_hosted: HTTP {resp.status_code}", error_category="server_error",
            )
        data = resp.json()
        choice0 = (data.get("choices") or [{}])[0]
        text = ((choice0.get("message") or {}).get("content") or "").strip()
        usage = data.get("usage") or {}
        finish = choice0.get("finish_reason")
        return GeminiResult(
            text=text, model=model,
            prompt_tokens=int(usage.get("prompt_tokens") or 0),
            completion_tokens=int(usage.get("completion_tokens") or 0),
            latency_ms=int((time.perf_counter() - started) * 1000),
            attempts=1,
            finish_reason=str(finish) if finish else None,
            truncated=finish == "length",
            error=None if text else "self_hosted: empty response",
            error_category=None if text else "empty",
        )
    except Exception as exc:
        logger.warning("Self-hosted LLM generate failed model=%s type=%s", model, type(exc).__name__)
        return GeminiResult(
            text="", model=model, latency_ms=int((time.perf_counter() - started) * 1000),
            attempts=1, error=f"self_hosted: {type(exc).__name__}", error_category="network",
        )


def self_hosted_generate_stream(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 90.0,
    usage_out: dict[str, int] | None = None,
    meta_out: dict[str, Any] | None = None,
    preferred_models: list[str] | None = None,
):
    base = self_hosted_base_url()
    if not base:
        raise RuntimeError("SELF_HOSTED_LLM_BASE_URL is not configured.")
    model = (preferred_models[0] if preferred_models else "") or self_hosted_model()
    payload = {
        "model": model,
        "messages": _build_messages(system_prompt, user_prompt, history),
        "temperature": temperature,
        "max_tokens": max(256, max_output_tokens),
        "stream": True,
    }
    deltas: list[str] = []
    finish_reason: str | None = None
    with httpx.stream("POST", f"{base}/chat/completions", headers=_headers(), json=payload, timeout=timeout) as resp:
        if resp.status_code >= 400:
            raise RuntimeError(f"self_hosted stream HTTP {resp.status_code}")
        for line in resp.iter_lines():
            if not line or not line.startswith("data:"):
                continue
            body = line[5:].strip()
            if body == "[DONE]":
                break
            try:
                chunk = _json.loads(body)
            except Exception:
                continue
            usage = chunk.get("usage") or {}
            if usage_out is not None and usage:
                if usage.get("prompt_tokens"):
                    usage_out["prompt_tokens"] = int(usage["prompt_tokens"])
                if usage.get("completion_tokens"):
                    usage_out["completion_tokens"] = int(usage["completion_tokens"])
            for choice in chunk.get("choices") or []:
                if choice.get("finish_reason"):
                    finish_reason = str(choice["finish_reason"])
                txt = (choice.get("delta") or {}).get("content")
                if txt:
                    deltas.append(txt)
                    yield txt, model
    if meta_out is not None:
        meta_out.update({
            "model": model,
            "complete": finish_reason is not None,
            "finish_reason": finish_reason,
            "truncated": finish_reason == "length",
        })
    if not deltas:
        raise RuntimeError("self_hosted: empty stream")


def self_hosted_generate_json(
    system_prompt: str,
    user_prompt: str,
    *,
    timeout: float = 40.0,
) -> dict[str, Any] | None:
    base = self_hosted_base_url()
    if not base:
        return None
    model = self_hosted_model()
    try:
        resp = httpx.post(
            f"{base}/chat/completions",
            headers=_headers(),
            json={
                "model": model,
                "messages": _build_messages(system_prompt, user_prompt),
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
                "max_tokens": 1800,
            },
            timeout=timeout,
        )
        if resp.status_code >= 400:
            return None
        content = ((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        return _parse_json(content)
    except Exception:
        return None


def self_hosted_request_tool_calls(
    system_prompt: str,
    user_prompt: str,
    *,
    function_declarations: list[dict[str, Any]],
    history: list[dict[str, str]] | None = None,
    tool_exchanges: list[dict[str, Any]] | None = None,
    timeout: float = 30.0,
) -> tuple[list[dict[str, Any]], str]:
    base = self_hosted_base_url()
    if not base:
        return [], ""
    tools = [
        {
            "type": "function",
            "function": {
                "name": (d.get("name") or "").strip(),
                "description": d.get("description") or "",
                "parameters": _normalize_schema(d.get("parameters") or {"type": "object", "properties": {}}),
            },
        }
        for d in (function_declarations or [])
        if (d.get("name") or "").strip()
    ]
    allowed = {t["function"]["name"] for t in tools}
    if not tools:
        return [], ""
    model = self_hosted_model()
    messages = _build_messages(system_prompt, user_prompt, history)
    for ex in tool_exchanges or []:
        cid = f"call_{ex.get('name', 'tool')}"
        messages.append({
            "role": "assistant",
            "tool_calls": [{"id": cid, "type": "function", "function": {"name": ex["name"], "arguments": _json.dumps(ex.get("args") or {})}}],
        })
        messages.append({"role": "tool", "tool_call_id": cid, "content": _json.dumps(ex.get("result") or {}, default=str)[:3000]})
    try:
        resp = httpx.post(
            f"{base}/chat/completions",
            headers=_headers(),
            json={"model": model, "messages": messages, "tools": tools, "tool_choice": "auto", "temperature": 0.1, "max_tokens": 512},
            timeout=timeout,
        )
        if resp.status_code >= 400:
            return [], ""
        raw_calls = ((resp.json().get("choices") or [{}])[0].get("message") or {}).get("tool_calls") or []
        out: list[dict[str, Any]] = []
        for tc in raw_calls:
            fn = tc.get("function") or {}
            cname = (fn.get("name") or "").strip()
            if cname not in allowed:
                continue
            raw_args = fn.get("arguments") or "{}"
            try:
                cargs = _json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
            except Exception:
                cargs = {}
            if isinstance(cargs, dict):
                out.append({"name": cname, "args": cargs})
        return out, model
    except Exception:
        return [], ""
