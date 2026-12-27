"""Server-side Cohere API v2 client for MHAstry AI (Neural RAG Rerank + Command A failover).

- API key stays server-side only (COHERE_API_KEY env var).
- Pooled IPv4 keep-alive httpx client to avoid Windows IPv6 stall timeouts.
- Provides neural cross-encoder reranking (`rerank-v4.0-fast` -> `rerank-v4.0-pro` -> `rerank-english-v3.0`)
  and full Command A chat / SSE streaming / JSON / tool-calling failover.
- Never logs API keys, auth headers, or private prompt content.
"""
from __future__ import annotations

import json as _json
import logging
import time
from typing import Any

import httpx

from app.core.config import settings
from app.integrations.gemini import GeminiResult

logger = logging.getLogger("mastry.cohere")

_CHAT_URL = "https://api.cohere.com/v2/chat"
_RERANK_URL = "https://api.cohere.com/v2/rerank"

_FALLBACK_RERANK_MODELS = ["rerank-v4.0-fast", "rerank-v4.0-pro", "rerank-english-v3.0"]
_FALLBACK_CHAT_MODELS = ["command-a-plus-05-2026", "command-a-03-2025"]

_IPV4_CLIENT: httpx.Client | None = None


def _http_client(timeout: float) -> httpx.Client:
    global _IPV4_CLIENT
    if _IPV4_CLIENT is None or _IPV4_CLIENT.is_closed:
        transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=0)
        _IPV4_CLIENT = httpx.Client(transport=transport, timeout=timeout)
    return _IPV4_CLIENT


def cohere_configured() -> bool:
    return bool((getattr(settings, "cohere_api_key", "") or "").strip())


def _headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {settings.cohere_api_key.strip()}",
        "Content-Type": "application/json",
    }


def _chat_models(preferred_models: list[str] | None = None) -> list[str]:
    out: list[str] = []
    for m in list(preferred_models or []) + [getattr(settings, "cohere_model", "")] + _FALLBACK_CHAT_MODELS:
        c = (m or "").strip()
        if c and c not in out:
            out.append(c)
    return out


def _rerank_models() -> list[str]:
    out: list[str] = []
    for m in [getattr(settings, "cohere_rerank_model", "")] + _FALLBACK_RERANK_MODELS:
        c = (m or "").strip()
        if c and c not in out:
            out.append(c)
    return out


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


def _extract_text(data: dict[str, Any]) -> str:
    parts = ((data.get("message") or {}).get("content") or [])
    return "".join(p.get("text", "") for p in parts if isinstance(p, dict) and p.get("type") == "text").strip()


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


def _normalize_schema(schema: Any) -> Any:
    if isinstance(schema, dict):
        return {k: (v.lower() if k == "type" and isinstance(v, str) else _normalize_schema(v)) for k, v in schema.items()}
    if isinstance(schema, list):
        return [_normalize_schema(x) for x in schema]
    return schema


def cohere_rerank(
    query: str,
    documents: list[str],
    *,
    top_n: int | None = None,
    timeout: float = 8.0,
) -> list[dict[str, Any]] | None:
    """Return [{'index': int, 'relevance_score': float}, ...] sorted descending, or None on failure."""
    if not cohere_configured() or not documents or not (query or "").strip():
        return None
    limit = min(len(documents), top_n or len(documents))
    for model in _rerank_models():
        try:
            resp = _http_client(timeout).post(
                _RERANK_URL,
                headers=_headers(),
                json={
                    "model": model,
                    "query": query[:2000],
                    "documents": [d[:4000] for d in documents],
                    "top_n": limit,
                },
                timeout=timeout,
            )
            if resp.status_code in {401, 403}:
                logger.warning("Cohere rerank auth/permission error status=%d", resp.status_code)
                return None
            if resp.status_code >= 400:
                logger.warning("Cohere rerank HTTP %d model=%s", resp.status_code, model)
                continue
            results = resp.json().get("results")
            if isinstance(results, list) and results:
                return results
        except Exception as exc:
            logger.warning("Cohere rerank failed model=%s type=%s", model, type(exc).__name__)
            continue
    return None


def cohere_generate(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 30.0,
    preferred_models: list[str] | None = None,
) -> GeminiResult:
    started = time.perf_counter()
    if not cohere_configured():
        return GeminiResult(text="", model="", error="Cohere API key is not configured.", error_category="auth")
    messages = _build_messages(system_prompt, user_prompt, history)
    last_error = "unknown"
    attempts = 0
    for model in _chat_models(preferred_models):
        attempts += 1
        try:
            resp = _http_client(timeout).post(
                _CHAT_URL,
                headers=_headers(),
                json={
                    "model": model,
                    "messages": messages,
                    "temperature": min(1.0, max(0.0, temperature)),
                    "max_tokens": max(256, max_output_tokens),
                },
                timeout=timeout,
            )
            if resp.status_code in {401, 403}:
                return GeminiResult(
                    text="", model=model, latency_ms=int((time.perf_counter() - started) * 1000),
                    attempts=attempts, error=f"{model}: HTTP {resp.status_code} (auth)", error_category="auth",
                )
            if resp.status_code >= 400:
                last_error = f"{model}: HTTP {resp.status_code}"
                logger.warning("Cohere HTTP %d model=%s", resp.status_code, model)
                continue
            data = resp.json()
            text = _extract_text(data)
            if not text:
                last_error = f"{model}: empty response"
                continue
            usage_tokens = ((data.get("usage") or {}).get("tokens") or {})
            pt = int(usage_tokens.get("input_tokens") or 0)
            ct = int(usage_tokens.get("output_tokens") or 0)
            finish = data.get("finish_reason")
            latency_ms = int((time.perf_counter() - started) * 1000)
            logger.info("Cohere ok model=%s latency_ms=%d in=%d out=%d", model, latency_ms, pt, ct)
            return GeminiResult(
                text=text, model=model, prompt_tokens=pt, completion_tokens=ct,
                latency_ms=latency_ms, attempts=attempts,
                finish_reason=str(finish) if finish else None,
                truncated=finish == "MAX_TOKENS",
            )
        except Exception as exc:
            last_error = f"{model}: {type(exc).__name__}"
            logger.warning("Cohere error model=%s type=%s", model, type(exc).__name__)
            continue
    return GeminiResult(
        text="", model="", latency_ms=int((time.perf_counter() - started) * 1000),
        attempts=attempts, error=last_error, error_category="provider_error",
    )


def cohere_generate_stream(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 45.0,
    usage_out: dict[str, int] | None = None,
    meta_out: dict[str, Any] | None = None,
    preferred_models: list[str] | None = None,
):
    if not cohere_configured():
        raise RuntimeError("Cohere API key is not configured.")
    messages = _build_messages(system_prompt, user_prompt, history)
    last_error = "unknown"
    for model in _chat_models(preferred_models):
        deltas: list[str] = []
        finish_reason: str | None = None
        try:
            with _http_client(timeout).stream(
                "POST",
                _CHAT_URL,
                headers=_headers(),
                json={
                    "model": model,
                    "messages": messages,
                    "temperature": min(1.0, max(0.0, temperature)),
                    "max_tokens": max(256, max_output_tokens),
                    "stream": True,
                },
                timeout=timeout,
            ) as resp:
                if resp.status_code in {401, 403}:
                    raise RuntimeError(f"Cohere auth error: HTTP {resp.status_code}")
                if resp.status_code >= 400:
                    last_error = f"{model}: HTTP {resp.status_code}"
                    continue
                for line in resp.iter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    body = line[5:].strip()
                    if not body or body == "[DONE]":
                        break
                    try:
                        ev = _json.loads(body)
                    except Exception:
                        continue
                    etype = ev.get("type")
                    if etype == "content-delta":
                        txt = (((ev.get("delta") or {}).get("message") or {}).get("content") or {}).get("text")
                        if txt:
                            deltas.append(txt)
                            yield txt, model
                    elif etype == "message-end":
                        delta_end = ev.get("delta") or {}
                        finish_reason = delta_end.get("finish_reason") or "COMPLETE"
                        toks = ((delta_end.get("usage") or {}).get("tokens") or {})
                        if usage_out is not None and toks:
                            if toks.get("input_tokens"):
                                usage_out["prompt_tokens"] = int(toks["input_tokens"])
                            if toks.get("output_tokens"):
                                usage_out["completion_tokens"] = int(toks["output_tokens"])
        except RuntimeError:
            raise
        except Exception as exc:
            last_error = f"{model}: {type(exc).__name__}"
            if deltas:
                if meta_out is not None:
                    meta_out.update({"model": model, "complete": False, "finish_reason": "INTERRUPTED", "truncated": True})
                return
            continue
        if deltas:
            complete = finish_reason is not None
            if meta_out is not None:
                meta_out.update({
                    "model": model,
                    "complete": complete,
                    "finish_reason": finish_reason,
                    "truncated": (not complete) or finish_reason == "MAX_TOKENS",
                })
            return
        last_error = f"{model}: empty stream"
    raise RuntimeError(f"Cohere provider error: {last_error}")


def cohere_generate_json(
    system_prompt: str,
    user_prompt: str,
    *,
    timeout: float = 20.0,
    preferred_models: list[str] | None = None,
) -> dict[str, Any] | None:
    if not cohere_configured():
        return None
    messages = _build_messages(system_prompt, user_prompt)
    for model in _chat_models(preferred_models):
        try:
            resp = _http_client(timeout).post(
                _CHAT_URL,
                headers=_headers(),
                json={
                    "model": model,
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                    "temperature": 0.2,
                    "max_tokens": 1800,
                },
                timeout=timeout,
            )
            if resp.status_code in {401, 403}:
                return None
            if resp.status_code >= 400:
                continue
            parsed = _parse_json(_extract_text(resp.json()))
            if parsed is not None:
                return parsed
        except Exception as exc:
            logger.warning("Cohere JSON error model=%s type=%s", model, type(exc).__name__)
            continue
    return None


def cohere_request_tool_calls(
    system_prompt: str,
    user_prompt: str,
    *,
    function_declarations: list[dict[str, Any]],
    history: list[dict[str, str]] | None = None,
    tool_exchanges: list[dict[str, Any]] | None = None,
    timeout: float = 16.0,
    preferred_models: list[str] | None = None,
) -> tuple[list[dict[str, Any]], str]:
    if not cohere_configured():
        return [], ""
    tools: list[dict[str, Any]] = []
    for d in function_declarations or []:
        name = (d.get("name") or "").strip()
        if not name:
            continue
        tools.append({
            "type": "function",
            "function": {
                "name": name,
                "description": d.get("description") or "",
                "parameters": _normalize_schema(d.get("parameters") or {"type": "object", "properties": {}}),
            },
        })
    allowed = {t["function"]["name"] for t in tools}
    if not tools:
        return [], ""
    messages = _build_messages(system_prompt, user_prompt, history)
    for ex in tool_exchanges or []:
        cid = f"call_{ex.get('name', 'tool')}"
        messages.append({
            "role": "assistant",
            "tool_calls": [{"id": cid, "type": "function", "function": {"name": ex["name"], "arguments": _json.dumps(ex.get("args") or {})}}],
        })
        messages.append({"role": "tool", "tool_call_id": cid, "content": _json.dumps(ex.get("result") or {}, default=str)[:3000]})
    for model in _chat_models(preferred_models):
        try:
            resp = _http_client(timeout).post(
                _CHAT_URL,
                headers=_headers(),
                json={"model": model, "messages": messages, "tools": tools, "temperature": 0.1, "max_tokens": 512},
                timeout=timeout,
            )
            if resp.status_code in {401, 403}:
                return [], ""
            if resp.status_code >= 400:
                continue
            raw_calls = (resp.json().get("message") or {}).get("tool_calls") or []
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
            continue
    return [], ""
