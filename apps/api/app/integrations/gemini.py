"""Server-side Google Gemini client for the MAstry AI assistant.

- API key stays server-side only (GEMINI_API_KEY env var).
- Ordered model fallback: configured model first, then known-good flash-lite IDs.
- Returns text plus token usage for cost monitoring.
- Never logs the API key or full prompts containing sensitive data.
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger("mastry.gemini")

_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# Ordered fallback candidates. The first entry honors GEMINI_MODEL when set.
_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
]

# Approximate per-1M token pricing (USD) for internal observability & cost monitoring.
_MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-flash-lite-latest": (0.10, 0.40),
    "gemini-3.1-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-3.5-flash": (0.30, 2.50),
    "gemini-2.5-pro": (1.25, 10.00),
}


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


def gemini_configured() -> bool:
    return bool(settings.gemini_api_key)


def _candidate_models() -> list[str]:
    models: list[str] = []
    for configured in (settings.gemini_model, settings.llm_model):
        if configured and configured not in models:
            models.append(configured)
    for m in _FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return models


def gemini_generate(
    system_prompt: str,
    user_prompt: str,
    *,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 2048,
    timeout: float = 30.0,
) -> GeminiResult:
    """Generate a chat response, trying each candidate model until one succeeds."""
    started = time.perf_counter()
    if not gemini_configured():
        return GeminiResult(text="", model="", error="Gemini API key is not configured.", latency_ms=0)

    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-12:]:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})
    contents.append({"role": "user", "parts": [{"text": user_prompt}]})

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_output_tokens},
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    last_error = "unknown"
    for idx, model in enumerate(_candidate_models()):
        try:
            resp = httpx.post(
                f"{_BASE}/{model}:generateContent",
                headers=headers,
                json=payload,
                timeout=timeout,
            )
            if resp.status_code in {400, 403, 404}:
                last_error = f"{model}: HTTP {resp.status_code}"
                continue  # model unavailable/invalid key -> try next
            if resp.status_code == 429:
                last_error = f"{model}: rate limited"
                continue
            resp.raise_for_status()
            data = resp.json()
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts).strip()
            usage = data.get("usageMetadata", {})
            if not text:
                last_error = f"{model}: empty response"
                continue
            return GeminiResult(
                text=text,
                model=model,
                prompt_tokens=int(usage.get("promptTokenCount", 0)),
                completion_tokens=int(usage.get("candidatesTokenCount", 0)),
                latency_ms=int((time.perf_counter() - started) * 1000),
                attempts=idx + 1,
            )
        except httpx.HTTPError as exc:
            last_error = f"{model}: {exc}"
            logger.warning("Gemini request failed for %s: %s", model, exc)
            continue

    return GeminiResult(
        text="",
        model="",
        latency_ms=int((time.perf_counter() - started) * 1000),
        attempts=len(_candidate_models()),
        error=last_error,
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
):
    """Yield text deltas from Gemini's streamGenerateContent endpoint.

    Yields tuples (delta_text, model_name). Falls back across candidate
    models; raises RuntimeError if every model fails.
    """
    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-12:]:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})
    contents.append({"role": "user", "parts": [{"text": user_prompt}]})

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_output_tokens},
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    last_error = "unknown"
    for model in _candidate_models():
        deltas: list[str] = []
        try:
            with httpx.stream(
                "POST",
                f"{_BASE}/{model}:streamGenerateContent?alt=sse",
                headers=headers,
                json=payload,
                timeout=timeout,
            ) as resp:
                if resp.status_code in {400, 403, 404, 429, 503}:
                    last_error = f"{model}: HTTP {resp.status_code}"
                    continue
                resp.raise_for_status()
                for line in resp.iter_lines():
                    if not line.startswith("data:"):
                        continue
                    body = line[5:].strip()
                    if not body or body == "[DONE]":
                        continue
                    try:
                        import json as _json
                        chunk = _json.loads(body)
                    except Exception:
                        continue
                    usage = chunk.get("usageMetadata") or {}
                    if usage_out is not None and usage:
                        usage_out["prompt_tokens"] = int(usage.get("promptTokenCount", usage_out.get("prompt_tokens", 0)))
                        usage_out["completion_tokens"] = int(usage.get("candidatesTokenCount", usage_out.get("completion_tokens", 0)))
                    for cand in chunk.get("candidates", []):
                        for part in cand.get("content", {}).get("parts", []):
                            t = part.get("text")
                            if t:
                                deltas.append(t)
                                yield t, model
                if deltas:
                    return
                last_error = f"{model}: empty stream"
        except httpx.HTTPError as exc:
            last_error = f"{model}: {exc}"
            logger.warning("Gemini stream failed for %s: %s", model, exc)
            continue

    raise RuntimeError(f"AI provider error: {last_error}")


_EMBED_MODEL = "gemini-embedding-001"
_EMBED_DIMS = 768


def gemini_embed(texts: list[str], *, timeout: float = 30.0) -> list[list[float]]:
    """Embed texts with gemini-embedding-001 at 768 dims (matches ai_knowledge_chunks).

    Returns one vector per input text, in order. Uses batchEmbedContents when
    available and falls back to per-text embedContent calls. Raises RuntimeError
    on failure.
    """
    if not gemini_configured():
        raise RuntimeError("Gemini API key is not configured.")
    if not texts:
        return []

    model = settings.gemini_embedding_model or _EMBED_MODEL
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    def embed_one(text: str) -> list[float]:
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
        resp.raise_for_status()
        emb = resp.json().get("embedding", {}).get("values")
        if not emb or len(emb) != _EMBED_DIMS:
            raise RuntimeError(f"Unexpected embedding dimensions: {len(emb or [])}")
        return [float(x) for x in emb]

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
        resp.raise_for_status()
        embeddings = resp.json().get("embeddings")
        if not isinstance(embeddings, list) or len(embeddings) != len(texts):
            raise RuntimeError("Batch embedding response did not match request count.")
        vectors: list[list[float]] = []
        for emb in embeddings:
            values = emb.get("values") if isinstance(emb, dict) else None
            if not values or len(values) != _EMBED_DIMS:
                raise RuntimeError(f"Unexpected embedding dimensions: {len(values or [])}")
            vectors.append([float(x) for x in values])
        return vectors
    except Exception as exc:
        logger.warning("Gemini batch embedding failed; falling back to per-text: %s", exc)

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

    Returns (tool_calls, model_name), where each tool_call is
    {"name": str, "args": dict}. Returns ([], model) if no tool is needed
    or if native function calling is unavailable.
    """
    if not gemini_configured() or not function_declarations:
        return [], ""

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

    for model in _candidate_models():
        try:
            resp = httpx.post(
                f"{_BASE}/{model}:generateContent",
                headers=headers,
                json=payload,
                timeout=timeout,
            )
            if resp.status_code in {400, 403, 404, 429, 503}:
                continue
            resp.raise_for_status()
            data = resp.json()
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            calls: list[dict[str, Any]] = []
            for part in parts:
                fc = part.get("functionCall")
                if isinstance(fc, dict) and fc.get("name"):
                    calls.append({"name": str(fc["name"]), "args": fc.get("args") if isinstance(fc.get("args"), dict) else {}})
            return calls, model
        except httpx.HTTPError as exc:
            logger.warning("Gemini native function calling failed for %s: %s", model, exc)
            continue
    return [], ""


def gemini_embed_query(text: str) -> list[float] | None:
    """Embed a single retrieval query; returns None on failure (caller falls back)."""
    try:
        return gemini_embed([text])[0]
    except Exception as exc:
        logger.warning("Query embedding failed: %s", exc)
        return None
