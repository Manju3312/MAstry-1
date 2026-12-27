"""Server-side Google Gemini client for the MHAstry AI assistant.

- API key stays server-side only (GEMINI_API_KEY env var).
- Ordered model fallback using verified, currently supported Gemini model IDs.
- Structured error taxonomy: stops immediately on auth, permission, invalid
  request, quota exhaustion, and safety blocks instead of blind fallback loops.
- Bounded retries with exponential backoff + jitter for transient 429/5xx/timeouts.
- Validates native functionCall names against the supplied declaration allowlist.
- Never logs the API key, auth headers, or full private prompts.
"""
from __future__ import annotations

import json as _json
import logging
import random
import time
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger("mastry.gemini")

_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# Verified supported Gemini models (gemini-2.5-flash removed after HTTP 404).
_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
]

# Approximate per-1M token pricing (USD) for internal observability & cost monitoring.
_MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-flash-lite-latest": (0.10, 0.40),
    "gemini-3.1-flash-lite": (0.10, 0.40),
    "gemini-flash-latest": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-3-flash-preview": (0.30, 2.50),
    "gemini-3.5-flash": (0.30, 2.50),
    "gemini-2.5-pro": (1.25, 10.00),
    "openai/gpt-oss-120b": (0.15, 0.60),
    "qwen/qwen3.8-27b": (0.18, 0.54),
    "openai/gpt-oss-20b": (0.075, 0.30),
    "command-a-plus-05-2026": (2.50, 10.00),
    "command-a-03-2025": (2.50, 10.00),
}

_BLOCK_FINISH_REASONS = {"SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"}
_MAX_TRANSIENT_RETRIES = 2
_RETRY_BASE_DELAY_S = 0.35


def estimate_cost_usd(model: str | None, prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate USD cost for a Gemini request (for observability dashboards)."""
    in_rate, out_rate = _MODEL_PRICING_PER_1M.get((model or "").strip().lower(), (0.15, 0.60))
    cost = (max(0, prompt_tokens) / 1_000_000.0) * in_rate + (max(0, completion_tokens) / 1_000_000.0) * out_rate
    return round(cost, 6)


@dataclass
class GeminiResult:
    text: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_ms: int = 0
    attempts: int = 0
    error: str | None = field(default=None)
    error_category: str | None = field(default=None)
    finish_reason: str | None = field(default=None)
    truncated: bool = False


class GeminiProviderError(RuntimeError):
    """Structured runtime error carrying a safe category for upstream handlers."""

    def __init__(self, message: str, category: str = "provider_error"):
        super().__init__(message)
        self.category = category


def gemini_configured() -> bool:
    return bool(settings.gemini_api_key)


def _candidate_models(preferred_models: list[str] | None = None) -> list[str]:
    models: list[str] = []
    for preferred in (preferred_models or []):
        cleaned = (preferred or "").strip()
        if cleaned and cleaned not in models:
            models.append(cleaned)
    for configured in (settings.gemini_model, settings.llm_model):
        cleaned = (configured or "").strip()
        if cleaned and cleaned not in models:
            models.append(cleaned)
    for m in _FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return models


def _safe_error_snippet(body_text: str) -> str:
    """Extract only safe error status/message text without echoing prompts or keys."""
    raw = (body_text or "").strip()
    if not raw:
        return ""
    try:
        parsed = _json.loads(raw)
        err = parsed.get("error") if isinstance(parsed, dict) else None
        if isinstance(err, dict):
            msg = str(err.get("message") or "")
            status = str(err.get("status") or "")
            return f"{status}: {msg}".strip(": ")[:180]
    except Exception:
        pass
    return raw[:140]


def classify_gemini_error(status_code: int, body_text: str = "") -> tuple[str, bool, bool]:
    """Classify a Gemini HTTP error into (category, retry_same_model, try_next_model)."""
    low = (body_text or "").lower()
    if status_code == 401 or "api_key_invalid" in low or "api key not valid" in low or "invalid api key" in low:
        return "auth", False, False
    if status_code == 403:
        if "quota" in low or "billing" in low:
            return "quota", False, False
        return "permission", False, False
    if status_code == 404:
        return "model_unavailable", False, True
    if status_code == 400:
        if "not found" in low and "model" in low:
            return "model_unavailable", False, True
        return "invalid_request", False, False
    if status_code == 429:
        # Gemini free-tier RPM limits also say "Quota exceeded ... PerMinute" — treat those as retryable rate limits.
        if "per minute" in low or "requestsperminute" in low or "tokensperminute" in low:
            return "rate_limit", True, True
        if "per day" in low or "perday" in low or "daily" in low or "limit: 0" in low or "billing" in low or "quota exceeded" in low:
            return "quota", False, False
        return "rate_limit", True, True
    if status_code in {500, 502, 503, 504}:
        return "server_error", True, True
    return "http_error", False, False


def _backoff_sleep(attempt: int) -> None:
    delay = _RETRY_BASE_DELAY_S * (2 ** attempt) + random.uniform(0.0, 0.15)
    time.sleep(min(delay, 2.0))


def _build_contents(history: list[dict[str, str]] | None, user_prompt: str) -> list[dict[str, Any]]:
    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-12:]:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})
    contents.append({"role": "user", "parts": [{"text": user_prompt}]})
    return contents


def gemini_generate(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 30.0,
    preferred_models: list[str] | None = None,
) -> GeminiResult:
    """Generate a chat response with bounded retries and safe model fallback."""
    started = time.perf_counter()
    if not gemini_configured():
        return GeminiResult(
            text="",
            model="",
            error="Gemini API key is not configured.",
            error_category="auth",
            latency_ms=0,
        )

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": _build_contents(history, user_prompt),
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_output_tokens},
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    last_error = "unknown"
    last_category = "provider_error"
    total_attempts = 0
    seen_models: set[str] = set()

    for model in _candidate_models(preferred_models):
        if model in seen_models:
            continue
        seen_models.add(model)

        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            total_attempts += 1
            try:
                resp = httpx.post(
                    f"{_BASE}/{model}:generateContent",
                    headers=headers,
                    json=payload,
                    timeout=timeout,
                )
            except httpx.TimeoutException:
                last_error = f"{model}: request timed out"
                last_category = "timeout"
                logger.warning("Gemini timeout model=%s retry=%d", model, retry_idx)
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break
            except httpx.HTTPError as exc:
                last_error = f"{model}: network error ({type(exc).__name__})"
                last_category = "network"
                logger.warning("Gemini network error model=%s type=%s retry=%d", model, type(exc).__name__, retry_idx)
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break

            if resp.status_code >= 400:
                body_text = resp.text or ""
                cat, retry_same, try_next = classify_gemini_error(resp.status_code, body_text)
                snippet = _safe_error_snippet(body_text)
                last_error = f"{model}: HTTP {resp.status_code} ({cat})" + (f" {snippet}" if snippet else "")
                last_category = cat
                logger.warning("Gemini HTTP error model=%s status=%d category=%s retry=%d", model, resp.status_code, cat, retry_idx)
                if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                if not try_next:
                    return GeminiResult(
                        text="",
                        model=model,
                        latency_ms=int((time.perf_counter() - started) * 1000),
                        attempts=total_attempts,
                        error=last_error,
                        error_category=cat,
                    )
                break

            try:
                data = resp.json()
            except Exception:
                last_error = f"{model}: invalid JSON response"
                last_category = "invalid_response"
                break

            usage = data.get("usageMetadata") or {}
            pt = int(usage.get("promptTokenCount", 0))
            ct = int(usage.get("candidatesTokenCount", 0))
            prompt_block = (data.get("promptFeedback") or {}).get("blockReason")
            candidates = data.get("candidates") or []
            if prompt_block and not candidates:
                return GeminiResult(
                    text="",
                    model=model,
                    prompt_tokens=pt,
                    completion_tokens=ct,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                    attempts=total_attempts,
                    error=f"{model}: prompt blocked ({prompt_block})",
                    error_category="blocked",
                    finish_reason=str(prompt_block),
                )

            cand0 = candidates[0] if candidates else {}
            finish_reason = cand0.get("finishReason")
            parts = (cand0.get("content") or {}).get("parts") or []
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()

            if finish_reason in _BLOCK_FINISH_REASONS and not text:
                return GeminiResult(
                    text="",
                    model=model,
                    prompt_tokens=pt,
                    completion_tokens=ct,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                    attempts=total_attempts,
                    error=f"{model}: response blocked ({finish_reason})",
                    error_category="blocked",
                    finish_reason=str(finish_reason),
                )
            if not text:
                last_error = f"{model}: empty response"
                last_category = "empty"
                logger.warning("Gemini empty response model=%s finish_reason=%s", model, finish_reason)
                break

            latency_ms = int((time.perf_counter() - started) * 1000)
            logger.info(
                "Gemini ok model=%s latency_ms=%d prompt_tokens=%d completion_tokens=%d finish=%s attempts=%d",
                model, latency_ms, pt, ct, finish_reason, total_attempts,
            )
            return GeminiResult(
                text=text,
                model=model,
                prompt_tokens=pt,
                completion_tokens=ct,
                latency_ms=latency_ms,
                attempts=total_attempts,
                finish_reason=str(finish_reason) if finish_reason else None,
                truncated=finish_reason == "MAX_TOKENS",
            )

    return GeminiResult(
        text="",
        model="",
        latency_ms=int((time.perf_counter() - started) * 1000),
        attempts=total_attempts,
        error=last_error,
        error_category=last_category,
    )


def gemini_generate_stream(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 30.0,
    usage_out: dict[str, int] | None = None,
    meta_out: dict[str, Any] | None = None,
    preferred_models: list[str] | None = None,
):
    """Yield text deltas from Gemini's streamGenerateContent endpoint.

    Yields tuples (delta_text, model_name). Stops immediately on non-retryable
    auth/permission/invalid_request/quota/safety errors. Raises GeminiProviderError
    when no valid response can be produced.
    """
    if not gemini_configured():
        raise GeminiProviderError("Gemini API key is not configured.", category="auth")

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": _build_contents(history, user_prompt),
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_output_tokens},
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    last_error = "unknown"
    last_category = "provider_error"
    seen_models: set[str] = set()

    for model in _candidate_models(preferred_models):
        if model in seen_models:
            continue
        seen_models.add(model)

        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            deltas: list[str] = []
            finish_reason: str | None = None
            block_reason: str | None = None
            try:
                with httpx.stream(
                    "POST",
                    f"{_BASE}/{model}:streamGenerateContent?alt=sse",
                    headers=headers,
                    json=payload,
                    timeout=timeout,
                ) as resp:
                    if resp.status_code >= 400:
                        body_bytes = resp.read()
                        body_text = body_bytes.decode("utf-8", errors="replace")
                        cat, retry_same, try_next = classify_gemini_error(resp.status_code, body_text)
                        last_error = f"{model}: HTTP {resp.status_code} ({cat})"
                        last_category = cat
                        logger.warning(
                            "Gemini stream HTTP error model=%s status=%d category=%s retry=%d",
                            model, resp.status_code, cat, retry_idx,
                        )
                        if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                            _backoff_sleep(retry_idx)
                            continue
                        if not try_next:
                            raise GeminiProviderError(f"AI provider error: {last_error}", category=cat)
                        break

                    for line in resp.iter_lines():
                        if not line.startswith("data:"):
                            continue
                        body = line[5:].strip()
                        if not body or body == "[DONE]":
                            continue
                        try:
                            chunk = _json.loads(body)
                        except Exception:
                            continue
                        usage = chunk.get("usageMetadata") or {}
                        if usage_out is not None and usage:
                            usage_out["prompt_tokens"] = int(usage.get("promptTokenCount", usage_out.get("prompt_tokens", 0)))
                            usage_out["completion_tokens"] = int(usage.get("candidatesTokenCount", usage_out.get("completion_tokens", 0)))
                        pf = (chunk.get("promptFeedback") or {}).get("blockReason")
                        if pf:
                            block_reason = str(pf)
                        for cand in chunk.get("candidates", []):
                            fr = cand.get("finishReason")
                            if fr:
                                finish_reason = str(fr)
                            for part in (cand.get("content") or {}).get("parts") or []:
                                t = part.get("text") if isinstance(part, dict) else None
                                if t:
                                    deltas.append(t)
                                    yield t, model
            except GeminiProviderError:
                raise
            except httpx.TimeoutException:
                last_error = f"{model}: stream timed out"
                last_category = "timeout"
                logger.warning("Gemini stream timeout model=%s retry=%d", model, retry_idx)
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
                last_category = "network"
                logger.warning("Gemini stream error model=%s type=%s retry=%d", model, type(exc).__name__, retry_idx)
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
                if not complete:
                    logger.warning("Gemini stream ended without finishReason model=%s", model)
                if meta_out is not None:
                    meta_out.update({
                        "model": model,
                        "complete": complete,
                        "finish_reason": finish_reason,
                        "truncated": (not complete) or finish_reason == "MAX_TOKENS",
                    })
                return

            if block_reason or finish_reason in _BLOCK_FINISH_REASONS:
                reason = block_reason or finish_reason or "SAFETY"
                raise GeminiProviderError(f"AI provider error: {model}: blocked ({reason})", category="blocked")

            last_error = f"{model}: empty stream"
            last_category = "empty"
            break

    raise GeminiProviderError(f"AI provider error: {last_error}", category=last_category)


_EMBED_MODEL = "gemini-embedding-001"
_EMBED_DIMS = 768


def gemini_embed(texts: list[str], *, timeout: float = 30.0) -> list[list[float]]:
    """Embed texts with gemini-embedding-001 at 768 dims (matches ai_knowledge_chunks).

    Stops immediately on auth/permission/quota/invalid_request errors and retries
    transient rate_limit/5xx/timeouts with bounded backoff.
    """
    if not gemini_configured():
        raise GeminiProviderError("Gemini API key is not configured.", category="auth")
    if not texts:
        return []

    model = settings.gemini_embedding_model or _EMBED_MODEL
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    def _validate_vector(values: Any) -> list[float]:
        if not isinstance(values, list) or len(values) != _EMBED_DIMS:
            raise GeminiProviderError(f"Unexpected embedding dimensions: {len(values or [])}", category="invalid_response")
        return [float(x) for x in values]

    def embed_one(text: str) -> list[float]:
        last_exc: Exception | None = None
        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            try:
                resp = httpx.post(
                    f"{_BASE}/{model}:embedContent",
                    headers=headers,
                    json={
                        "model": f"models/{model}",
                        "content": {"parts": [{"text": text[:8000]}]},
                        "outputDimensionality": _EMBED_DIMS,
                    },
                    timeout=timeout,
                )
            except httpx.HTTPError as exc:
                last_exc = exc
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                raise GeminiProviderError(f"Embedding network error ({type(exc).__name__})", category="network") from exc

            if resp.status_code >= 400:
                cat, retry_same, _ = classify_gemini_error(resp.status_code, resp.text or "")
                if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                raise GeminiProviderError(f"Embedding failed: HTTP {resp.status_code} ({cat})", category=cat)
            emb = resp.json().get("embedding", {}).get("values")
            return _validate_vector(emb)
        raise GeminiProviderError(f"Embedding failed: {last_exc}", category="provider_error")

    for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
        try:
            resp = httpx.post(
                f"{_BASE}/{model}:batchEmbedContents",
                headers=headers,
                json={
                    "requests": [
                        {
                            "model": f"models/{model}",
                            "content": {"parts": [{"text": text[:8000]}]},
                            "outputDimensionality": _EMBED_DIMS,
                        }
                        for text in texts
                    ]
                },
                timeout=timeout,
            )
        except httpx.HTTPError as exc:
            logger.warning("Gemini batch embedding network error type=%s retry=%d", type(exc).__name__, retry_idx)
            if retry_idx < _MAX_TRANSIENT_RETRIES:
                _backoff_sleep(retry_idx)
                continue
            break

        if resp.status_code >= 400:
            cat, retry_same, _ = classify_gemini_error(resp.status_code, resp.text or "")
            logger.warning("Gemini batch embedding HTTP error status=%d category=%s retry=%d", resp.status_code, cat, retry_idx)
            if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                _backoff_sleep(retry_idx)
                continue
            if cat in {"auth", "permission", "invalid_request", "quota"}:
                raise GeminiProviderError(f"Embedding failed: HTTP {resp.status_code} ({cat})", category=cat)
            break

        try:
            embeddings = resp.json().get("embeddings")
            if not isinstance(embeddings, list) or len(embeddings) != len(texts):
                raise GeminiProviderError("Batch embedding response did not match request count.", category="invalid_response")
            return [_validate_vector(emb.get("values") if isinstance(emb, dict) else None) for emb in embeddings]
        except GeminiProviderError:
            break
        except Exception as exc:
            logger.warning("Gemini batch embedding parse error type=%s", type(exc).__name__)
            break

    return [embed_one(text) for text in texts]


def gemini_request_tool_calls(
    system_prompt: str,
    user_prompt: str,
    *,
    function_declarations: list[dict[str, Any]],
    history: list[dict[str, str]] | None = None,
    tool_exchanges: list[dict[str, Any]] | None = None,
    timeout: float = 18.0,
) -> tuple[list[dict[str, Any]], str]:
    """Ask Gemini using native functionDeclarations whether to call tools.

    Validates returned functionCall names against `function_declarations` and
    ensures args are JSON objects. Stops immediately on auth/permission/quota errors.
    """
    if not gemini_configured() or not function_declarations:
        return [], ""

    allowed_names = {
        str(decl.get("name"))
        for decl in function_declarations
        if isinstance(decl, dict) and decl.get("name")
    }

    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-8:]:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")[:800]}]})
    contents.append({"role": "user", "parts": [{"text": user_prompt}]})
    for ex in (tool_exchanges or []):
        contents.append({
            "role": "model",
            "parts": [{"functionCall": {"name": ex["name"], "args": ex.get("args") or {}}}],
        })
        contents.append({
            "role": "user",
            "parts": [{"functionResponse": {"name": ex["name"], "response": {"result": ex.get("result") or {}}}}],
        })

    payload: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "tools": [{"functionDeclarations": function_declarations}],
        "toolConfig": {"functionCallingConfig": {"mode": "AUTO"}},
        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 512},
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    seen_models: set[str] = set()
    for model in _candidate_models():
        if model in seen_models:
            continue
        seen_models.add(model)

        for retry_idx in range(_MAX_TRANSIENT_RETRIES + 1):
            try:
                resp = httpx.post(
                    f"{_BASE}/{model}:generateContent",
                    headers=headers,
                    json=payload,
                    timeout=timeout,
                )
            except httpx.HTTPError as exc:
                logger.warning("Gemini tool calling error model=%s type=%s retry=%d", model, type(exc).__name__, retry_idx)
                if retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                break

            if resp.status_code >= 400:
                cat, retry_same, try_next = classify_gemini_error(resp.status_code, resp.text or "")
                logger.warning("Gemini tool calling HTTP status=%d category=%s model=%s", resp.status_code, cat, model)
                if retry_same and retry_idx < _MAX_TRANSIENT_RETRIES:
                    _backoff_sleep(retry_idx)
                    continue
                if not try_next:
                    return [], model
                break

            try:
                data = resp.json()
            except Exception:
                break

            cand0 = (data.get("candidates") or [{}])[0]
            parts = (cand0.get("content") or {}).get("parts") or []
            calls: list[dict[str, Any]] = []
            for part in parts:
                if not isinstance(part, dict):
                    continue
                fc = part.get("functionCall")
                if not isinstance(fc, dict):
                    continue
                cname = fc.get("name")
                cargs = fc.get("args")
                if not isinstance(cname, str) or cname not in allowed_names:
                    logger.warning("Ignoring unknown/disallowed functionCall name=%s", str(cname)[:60])
                    continue
                if cargs is None:
                    cargs = {}
                if not isinstance(cargs, dict):
                    logger.warning("Ignoring malformed functionCall args for name=%s", cname)
                    continue
                calls.append({"name": cname, "args": cargs})
            return calls, model
    return [], ""


def gemini_embed_query(text: str) -> list[float] | None:
    """Embed a single retrieval query; returns None on failure (caller falls back).

    Uses a tight timeout so a slow/rate-limited embedding call cannot stall the
    chat turn — callers degrade gracefully to FTS/keyword retrieval."""
    try:
        return gemini_embed([text], timeout=6.0)[0]
    except Exception as exc:
        logger.warning("Query embedding failed type=%s category=%s", type(exc).__name__, getattr(exc, "category", "unknown"))
        return None
