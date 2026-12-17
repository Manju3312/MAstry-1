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
]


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
