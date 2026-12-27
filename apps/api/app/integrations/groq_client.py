"""Server-side Groq Cloud API client for the MHAstry AI unified assistant.

- API key stays server-side only (GROQ_API_KEY env var).
- OpenAI-compatible /chat/completions adapter with SSE streaming, strict JSON
  output mode, and allowlist-validated function calling.
- Bounded retries with exponential backoff + jitter on transient 429/5xx/timeouts.
- Stops immediately on auth/permission/invalid-request errors (no blind loops).
- Never logs API keys, auth headers, or full private prompts.
- Streams only user-facing `content` tokens (never leaks internal `reasoning`).
"""
from __future__ import annotations

import json as _json
import logging
import random
import time
from typing import Any

import httpx

from app.core.config import settings
from app.integrations.gemini import GeminiResult

logger = logging.getLogger("mastry.groq")

_BASE = "https://api.groq.com/openai/v1/chat/completions"

# Force IPv4 keep-alive transport so Windows httpx never stalls on dead IPv6 routes.
_IPV4_CLIENT: httpx.Client | None = None


def _http_client(timeout: float) -> httpx.Client:
    global _IPV4_CLIENT
    if _IPV4_CLIENT is None or _IPV4_CLIENT.is_closed:
        transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=0)
        _IPV4_CLIENT = httpx.Client(transport=transport, timeout=timeout)
    return _IPV4_CLIENT

# Verified active models on Groq Cloud (ordered strongest -> fastest).
_FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
]

# Approximate per-1M token pricing (USD) for internal observability dashboards.
_GROQ_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "openai/gpt-oss-120b": (0.15, 0.60),
    "qwen/qwen3.8-27b": (0.18, 0.54),
    "openai/gpt-oss-20b": (0.075, 0.30),
}

_MAX_TRANSIENT_RETRIES = 2
_RETRY_BASE_DELAY_S = 0.4


def groq_configured() -> bool:
    return bool((settings.groq_api_key or "").strip())


def estimate_groq_cost_usd(model: str | None, prompt_tokens: int, completion_tokens: int) -> float:
    in_rate, out_rate = _GROQ_PRICING_PER_1M.get((model or "").strip().lower(), (0.15, 0.60))
    return round(
        (max(0, prompt_tokens) / 1_000_000.0) * in_rate
        + (max(0, completion_tokens) / 1_000_000.0) * out_rate,
        6,
    )


def _candidate_models(preferred_models: list[str] | None = None) -> list[str]:
    models: list[str] = []
    for preferred in (preferred_models or []):
        c = (preferred or "").strip()
        if c and c not in models:
            models.append(c)
    configured = (getattr(settings, "groq_model", "") or "").strip()
    if configured and configured not in models:
        models.append(configured)
    for m in _FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return models


def _backoff_sleep(attempt: int) -> None:
    delay = _RETRY_BASE_DELAY_S * (2 ** attempt) + random.uniform(0.05, 0.25)
    time.sleep(min(delay, 3.0))


def _classify_error(status_code: int, body_text: str = "") -> tuple[str, bool, bool]:
    """Return (category, retry_same_model, try_next_model)."""
    low = (body_text or "").lower()
    if status_code == 401 or "invalid_api_key" in low or "invalid api key" in low:
        return "auth", False, False
    if status_code == 403:
        return "permission", False, False
    if status_code == 404 or "model_not_found" in low or "decommissioned" in low:
        return "model_unavailable", False, True
    if status_code == 429:
        if "daily" in low or "per day" in low or "tpd" in low:
            return "quota", False, True
        return "rate_limit", True, True
    if status_code == 400:
        if "json" in low or "tool" in low or "reasoning" in low:
            return "invalid_request", False, True
        return "invalid_request", False, False
    if status_code >= 500:
        return "server_error", True, True
    return "provider_error", False, True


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
    """Convert Gemini uppercase JSON schema types (OBJECT/STRING/...) to standard lowercase."""
    if isinstance(schema, dict):
        out: dict[str, Any] = {}
        for k, v in schema.items():
            if k == "type" and isinstance(v, str):
                out[k] = v.lower()
            else:
                out[k] = _normalize_schema(v)
        return out
    if isinstance(schema, list):
        return [_normalize_schema(x) for x in schema]
    return schema


def _convert_tool_declarations(function_declarations: list[dict[str, Any]]) -> list[dict[str, Any]]:
    tools: list[dict[str, Any]] = []
    for d in function_declarations or []:
        name = (d.get("name") or "").strip()
        if not name:
            continue
        params = _normalize_schema(d.get("parameters") or {"type": "object", "properties": {}})
        tools.append({
            "type": "function",
            "function": {
                "name": name,
                "description": d.get("description") or "",
                "parameters": params,
            },
        })
    return tools


def _parse_json_payload(raw_text: str) -> dict[str, Any] | None:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        data = _json.loads(cleaned)
        return data if isinstance(data, dict) else None
    except Exception:
        # Attempt to slice the outermost JSON object if extra prose surrounded it.
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                data = _json.loads(cleaned[start : end + 1])
                return data if isinstance(data, dict) else None
            except Exception:
                return None
        return None


def _headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {settings.groq_api_key.strip()}",
        "Content-Type": "application/json",
    }


def groq_generate(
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
    if not groq_configured():
        return GeminiResult(text="", model="", error="Groq API key is not configured.", error_category="auth")

    messages = _build_messages(system_prompt, user_prompt, history)
    last_error = "unknown"
    last_category = "provider_error"
    attempts = 0
    seen: set[str] = set()

    for model in _candidate_models(preferred_models):
        if model in seen:
            continue
        seen.add(model)
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max(256, max_output_tokens),
        }
        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            attempts += 1
            try:
                resp = _http_client(timeout).post(_BASE, headers=_headers(), json=payload, timeout=timeout)
            except httpx.TimeoutException:
                last_error = f"{model}: request timed out"
                last_category = "timeout"
                logger.warning("Groq timeout model=%s retry=%d", model, retry_idx)
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break
            except httpx.HTTPError as exc:
                last_error = f"{model}: network error ({type(exc).__name__})"
                last_category = "network"
                logger.warning("Groq network error model=%s type=%s retry=%d", model, type(exc).__name__, retry_idx)
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break

            if resp.status_code >= 400:
                cat, retry_same, try_next = _classify_error(resp.status_code, resp.text or "")
                last_error = f"{model}: HTTP {resp.status_code} ({cat})"
                last_category = cat
                logger.warning("Groq HTTP error model=%s status=%d category=%s retry=%d", model, resp.status_code, cat, retry_idx)
                if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                if not try_next:
                    return GeminiResult(
                        text="", model=model,
                        latency_ms=int((time.perf_counter() - started) * 1000),
                        attempts=attempts, error=last_error, error_category=cat,
                    )
                break

            try:
                data = resp.json()
            except Exception:
                last_error = f"{model}: invalid JSON response"
                last_category = "invalid_response"
                break

            choice0 = (data.get("choices") or [{}])[0]
            msg = choice0.get("message") or {}
            text = (msg.get("content") or "").strip()
            finish = choice0.get("finish_reason")
            usage = data.get("usage") or {}
            pt = int(usage.get("prompt_tokens") or 0)
            ct = int(usage.get("completion_tokens") or 0)
            if not text:
                last_error = f"{model}: empty content"
                last_category = "empty"
                break

            latency_ms = int((time.perf_counter() - started) * 1000)
            logger.info("Groq ok model=%s latency_ms=%d prompt=%d completion=%d finish=%s", model, latency_ms, pt, ct, finish)
            return GeminiResult(
                text=text, model=model, prompt_tokens=pt, completion_tokens=ct,
                latency_ms=latency_ms, attempts=attempts,
                finish_reason=str(finish) if finish else None,
                truncated=finish == "length",
            )

    return GeminiResult(
        text="", model="",
        latency_ms=int((time.perf_counter() - started) * 1000),
        attempts=attempts, error=last_error, error_category=last_category,
    )


def groq_generate_stream(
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
    """Yield (delta_text, model_name) tuples from Groq's SSE stream."""
    if not groq_configured():
        raise RuntimeError("Groq API key is not configured.")

    messages = _build_messages(system_prompt, user_prompt, history)
    last_error = "unknown"
    seen: set[str] = set()

    for model in _candidate_models(preferred_models):
        if model in seen:
            continue
        seen.add(model)
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max(256, max_output_tokens),
            "stream": True,
        }
        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            deltas: list[str] = []
            finish_reason: str | None = None
            try:
                with _http_client(timeout).stream("POST", _BASE, headers=_headers(), json=payload, timeout=timeout) as resp:
                    if resp.status_code >= 400:
                        body_text = resp.read().decode("utf-8", errors="replace")
                        cat, retry_same, try_next = _classify_error(resp.status_code, body_text)
                        last_error = f"{model}: HTTP {resp.status_code} ({cat})"
                        logger.warning("Groq stream HTTP error model=%s status=%d category=%s retry=%d", model, resp.status_code, cat, retry_idx)
                        if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                            _backoff_sleep(retry_idx)
                            continue
                        if not try_next:
                            raise RuntimeError(f"AI provider error: {last_error}")
                        break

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
                        usage = chunk.get("usage") or (chunk.get("x_groq") or {}).get("usage") or {}
                        if usage_out is not None and usage:
                            if usage.get("prompt_tokens"):
                                usage_out["prompt_tokens"] = int(usage["prompt_tokens"])
                            if usage.get("completion_tokens"):
                                usage_out["completion_tokens"] = int(usage["completion_tokens"])
                        for choice in chunk.get("choices") or []:
                            fr = choice.get("finish_reason")
                            if fr:
                                finish_reason = str(fr)
                            delta = choice.get("delta") or {}
                            # Only yield user-visible content, never internal reasoning traces.
                            txt = delta.get("content")
                            if txt:
                                deltas.append(txt)
                                yield txt, model
            except httpx.TimeoutException:
                last_error = f"{model}: stream timed out"
                logger.warning("Groq stream timeout model=%s retry=%d", model, retry_idx)
                if deltas:
                    if meta_out is not None:
                        meta_out.update({"model": model, "complete": False, "finish_reason": "TIMEOUT", "truncated": True})
                    return
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break
            except httpx.HTTPError as exc:
                last_error = f"{model}: stream error ({type(exc).__name__})"
                logger.warning("Groq stream error model=%s type=%s retry=%d", model, type(exc).__name__, retry_idx)
                if deltas:
                    if meta_out is not None:
                        meta_out.update({"model": model, "complete": False, "finish_reason": "INTERRUPTED", "truncated": True})
                    return
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break

            if deltas:
                complete = finish_reason is not None
                if meta_out is not None:
                    meta_out.update({
                        "model": model,
                        "complete": complete,
                        "finish_reason": finish_reason,
                        "truncated": (not complete) or finish_reason == "length",
                    })
                return

            last_error = f"{model}: empty stream"
            break

    raise RuntimeError(f"Groq provider error: {last_error}")


def groq_generate_json(
    system_prompt: str,
    user_prompt: str,
    *,
    timeout: float = 20.0,
    preferred_models: list[str] | None = None,
) -> dict[str, Any] | None:
    if not groq_configured():
        return None
    messages = _build_messages(system_prompt, user_prompt)
    for model in _candidate_models(preferred_models):
        try:
            resp = _http_client(timeout).post(
                _BASE,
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
            if resp.status_code >= 400:
                cat, _, try_next = _classify_error(resp.status_code, resp.text or "")
                logger.warning("Groq JSON error model=%s status=%d category=%s", model, resp.status_code, cat)
                if not try_next:
                    return None
                continue
            text = ((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content") or ""
            parsed = _parse_json_payload(text)
            if parsed is not None:
                return parsed
        except Exception as exc:
            logger.warning("Groq JSON request failed model=%s type=%s", model, type(exc).__name__)
            continue
    return None


def groq_request_tool_calls(
    system_prompt: str,
    user_prompt: str,
    *,
    function_declarations: list[dict[str, Any]],
    history: list[dict[str, str]] | None = None,
    tool_exchanges: list[dict[str, Any]] | None = None,
    timeout: float = 16.0,
    preferred_models: list[str] | None = None,
) -> tuple[list[dict[str, Any]], str]:
    """Request allowlisted native function calls from Groq."""
    if not groq_configured():
        return [], ""

    tools = _convert_tool_declarations(function_declarations)
    allowed_names = {t["function"]["name"] for t in tools}
    if not tools:
        return [], ""

    messages = _build_messages(system_prompt, user_prompt, history)
    for ex in tool_exchanges or []:
        call_id = f"call_{ex.get('name', 'tool')}"
        messages.append({
            "role": "assistant",
            "tool_calls": [{
                "id": call_id,
                "type": "function",
                "function": {
                    "name": ex["name"],
                    "arguments": _json.dumps(ex.get("args") or {}),
                },
            }],
        })
        messages.append({
            "role": "tool",
            "tool_call_id": call_id,
            "content": _json.dumps(ex.get("result") or {}, default=str)[:3000],
        })

    for model in _candidate_models(preferred_models):
        try:
            resp = _http_client(timeout).post(
                _BASE,
                headers=_headers(),
                json={
                    "model": model,
                    "messages": messages,
                    "tools": tools,
                    "tool_choice": "auto",
                    "temperature": 0.1,
                    "max_tokens": 512,
                },
                timeout=timeout,
            )
            if resp.status_code >= 400:
                _, _, try_next = _classify_error(resp.status_code, resp.text or "")
                if not try_next:
                    return [], ""
                continue
            msg = ((resp.json().get("choices") or [{}])[0].get("message") or {})
            raw_calls = msg.get("tool_calls") or []
            validated: list[dict[str, Any]] = []
            for tc in raw_calls:
                fn = tc.get("function") or {}
                cname = (fn.get("name") or "").strip()
                if cname not in allowed_names:
                    continue
                raw_args = fn.get("arguments") or "{}"
                try:
                    cargs = _json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
                except Exception:
                    cargs = {}
                if isinstance(cargs, dict):
                    validated.append({"name": cname, "args": cargs})
            return validated, model
        except Exception as exc:
            logger.warning("Groq tool call failed model=%s type=%s", model, type(exc).__name__)
            continue
    return [], ""
