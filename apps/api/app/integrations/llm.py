"""Multi-provider LLM inference adapter (OpenAI-compatible, Gemini, Groq)."""
from __future__ import annotations

import json
import logging
from typing import Any
import httpx
from app.core.config import settings

logger = logging.getLogger("mastry.llm")


def active_llm_provider() -> str | None:
    if settings.llm_api_key:
        return "openai_compatible"
    pref = (getattr(settings, "ai_primary_provider", "groq") or "groq").strip().lower()
    if pref == "gemini" and settings.gemini_api_key:
        return "gemini"
    if settings.groq_api_key:
        return "groq"
    if settings.gemini_api_key:
        return "gemini"
    return None


def _parse_json_payload(raw_text: str) -> dict[str, Any] | None:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        data = json.loads(cleaned)
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def chat_json(system_prompt: str, user_prompt: str, timeout: float = 12.0) -> dict[str, Any] | None:
    if settings.llm_api_key:
        base = (settings.llm_base_url or "https://api.openai.com/v1").rstrip("/")
        model = settings.llm_model or "gpt-4o-mini"
        try:
            resp = httpx.post(
                f"{base}/chat/completions",
                headers={"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"},
                json={
                    "model": model,
                    "response_format": {"type": "json_object"},
                    "temperature": 0.2,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                },
                timeout=timeout,
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"]
            return _parse_json_payload(text)
        except Exception as exc:
            logger.warning("OpenAI-compatible LLM request failed: %s", exc)
            return None

    def _try_groq() -> dict[str, Any] | None:
        if not settings.groq_api_key:
            return None
        from app.integrations.groq_client import groq_generate_json
        return groq_generate_json(system_prompt, user_prompt, timeout=timeout)

    def _try_gemini() -> dict[str, Any] | None:
        if not settings.gemini_api_key:
            return None
        from app.integrations.gemini import _candidate_models, classify_gemini_error
        for candidate in _candidate_models():
            try:
                gen_cfg: dict[str, Any] = {"responseMimeType": "application/json", "temperature": 0.2}
                if "lite" not in candidate:
                    gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}
                resp = httpx.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"},
                    json={
                        "systemInstruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                        "generationConfig": gen_cfg,
                    },
                    timeout=timeout,
                )
                if resp.status_code >= 400:
                    cat, _, try_next = classify_gemini_error(resp.status_code, resp.text or "")
                    logger.warning("Gemini JSON HTTP status=%d category=%s model=%s", resp.status_code, cat, candidate)
                    if not try_next:
                        return None
                    continue
                parts = ((resp.json().get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
                parsed = _parse_json_payload(text)
                if parsed is not None:
                    return parsed
            except Exception as exc:
                logger.warning("Gemini JSON request failed model=%s type=%s", candidate, type(exc).__name__)
                continue
        return None

    def _try_cohere() -> dict[str, Any] | None:
        if not getattr(settings, "cohere_api_key", ""):
            return None
        from app.integrations.cohere_client import cohere_generate_json
        return cohere_generate_json(system_prompt, user_prompt, timeout=timeout)

    pref = (getattr(settings, "ai_primary_provider", "groq") or "groq").strip().lower()
    if pref == "gemini":
        order = (_try_gemini, _try_cohere, _try_groq)
    elif pref == "cohere":
        order = (_try_cohere, _try_groq, _try_gemini)
    else:
        order = (_try_groq, _try_cohere, _try_gemini)
    for fn in order:
        out = fn()
        if out is not None:
            return out

    return None
