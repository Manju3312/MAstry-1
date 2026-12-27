"""Unified Model Gateway: task-based routing, streaming normalization, cancellation, and token counting."""
from __future__ import annotations

from collections.abc import Iterator
from typing import Any, TypeVar

from pydantic import BaseModel

from app.integrations.gemini import GeminiResult
from app.services.ai.provider_registry import (
    ModelProvider,
    cancellation_registry,
    get_fallback_providers,
    get_primary_provider,
)
from app.services.ai.token_manager import estimate_tokens as _est_tokens

T = TypeVar("T", bound=BaseModel)

# Task-aware generation profiles (temperature & output budget).
_TASK_PROFILES: dict[str, tuple[float, int]] = {
    "chat": (0.4, 2400),
    "general": (0.45, 2400),
    "coding": (0.15, 4096),
    "math": (0.1, 2800),
    "reasoning": (0.2, 3000),
    "tutor": (0.35, 3200),
    "exam": (0.25, 3200),
    "resume": (0.2, 2600),
    "research": (0.25, 3200),
    "career": (0.3, 3000),
    "recruiter": (0.2, 2600),
    "summary": (0.15, 640),
    "tool_routing": (0.1, 512),
}

# Verified task-based model tiers per provider.
_GROQ_REASONING_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
_GROQ_FAST_MODELS = ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", "openai/gpt-oss-120b"]
_COHERE_MODELS = ["command-a-plus-05-2026", "command-a-03-2025"]
_GEMINI_REASONING_MODELS = ["gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"]
_GEMINI_FAST_MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"]
_HIGH_REASONING_TASKS = frozenset({"coding", "math", "reasoning", "exam", "research", "resume", "tutor"})


class ModelGateway:
    """Single gateway through which all MHAstry AI capabilities invoke LLMs (with automatic failover)."""

    def __init__(self, provider: ModelProvider | None = None) -> None:
        self._explicit_provider = provider

    def _active_provider(self) -> ModelProvider:
        return self._explicit_provider or get_primary_provider()

    def _backup_providers(self, primary: ModelProvider) -> list[ModelProvider]:
        if self._explicit_provider is not None:
            return []
        return [fb for fb in get_fallback_providers() if fb.name != primary.name]

    def _profile(self, task_type: str, temperature: float | None, max_output_tokens: int | None) -> tuple[float, int]:
        def_temp, def_max = _TASK_PROFILES.get(task_type, _TASK_PROFILES["chat"])
        return (
            def_temp if temperature is None else temperature,
            def_max if max_output_tokens is None else max_output_tokens,
        )

    def _preferred_models(self, task_type: str, provider_name: str | None = None) -> list[str]:
        pname = provider_name or self._active_provider().name
        is_hard = task_type in _HIGH_REASONING_TASKS
        if pname == "self_hosted":
            from app.integrations.self_hosted_client import self_hosted_model
            return [self_hosted_model()]
        if pname == "groq":
            return list(_GROQ_REASONING_MODELS if is_hard else _GROQ_FAST_MODELS)
        if pname == "cohere":
            return list(_COHERE_MODELS)
        return list(_GEMINI_REASONING_MODELS if is_hard else _GEMINI_FAST_MODELS)

    def estimate_tokens(self, text: str | None) -> int:
        return _est_tokens(text)

    def cancel(self, request_id: str) -> bool:
        return cancellation_registry.cancel(request_id)

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        task_type: str = "chat",
        temperature: float | None = None,
        max_output_tokens: int | None = None,
        timeout: float = 30.0,
    ) -> GeminiResult:
        temp, max_tok = self._profile(task_type, temperature, max_output_tokens)
        primary = self._active_provider()
        res = primary.generate(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temp,
            max_output_tokens=max_tok,
            timeout=timeout,
            preferred_models=self._preferred_models(task_type, primary.name),
        )
        if res.text:
            return res
        if res.error_category not in {"blocked"}:
            for fallback in self._backup_providers(primary):
                fb_res = fallback.generate(
                    system_prompt,
                    user_prompt,
                    history=history,
                    temperature=temp,
                    max_output_tokens=max_tok,
                    timeout=timeout,
                    preferred_models=self._preferred_models(task_type, fallback.name),
                )
                if fb_res.text:
                    return fb_res
        return res

    def generate_stream(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        task_type: str = "chat",
        temperature: float | None = None,
        max_output_tokens: int | None = None,
        timeout: float = 45.0,
        request_id: str | None = None,
        usage_out: dict[str, int] | None = None,
        meta_out: dict[str, Any] | None = None,
    ) -> Iterator[tuple[str, str]]:
        temp, max_tok = self._profile(task_type, temperature, max_output_tokens)
        cancel_ev = cancellation_registry.register(request_id) if request_id else None
        primary = self._active_provider()
        yielded = False
        try:
            try:
                for delta, model in primary.generate_stream(
                    system_prompt,
                    user_prompt,
                    history=history,
                    temperature=temp,
                    max_output_tokens=max_tok,
                    timeout=timeout,
                    usage_out=usage_out,
                    meta_out=meta_out,
                    preferred_models=self._preferred_models(task_type, primary.name),
                ):
                    if cancel_ev is not None and cancel_ev.is_set():
                        if meta_out is not None:
                            meta_out["cancelled"] = True
                            meta_out["complete"] = False
                        return
                    yielded = True
                    yield delta, model
                return
            except RuntimeError:
                if yielded:
                    raise
                fallbacks = self._backup_providers(primary)
                if not fallbacks:
                    raise
                last_exc: Exception | None = None
                for fallback in fallbacks:
                    try:
                        for delta, model in fallback.generate_stream(
                            system_prompt,
                            user_prompt,
                            history=history,
                            temperature=temp,
                            max_output_tokens=max_tok,
                            timeout=timeout,
                            usage_out=usage_out,
                            meta_out=meta_out,
                            preferred_models=self._preferred_models(task_type, fallback.name),
                        ):
                            if cancel_ev is not None and cancel_ev.is_set():
                                if meta_out is not None:
                                    meta_out["cancelled"] = True
                                    meta_out["complete"] = False
                                return
                            yielded = True
                            yield delta, model
                        return
                    except RuntimeError as fb_exc:
                        last_exc = fb_exc
                        if yielded:
                            raise
                        continue
                if last_exc:
                    raise last_exc
                raise
        finally:
            if request_id:
                cancellation_registry.release(request_id)

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        schema: type[T] | None = None,
        timeout: float = 20.0,
    ) -> dict[str, Any] | T | None:
        primary = self._active_provider()
        raw = primary.generate_structured(system_prompt, user_prompt, timeout=timeout)
        if raw is None:
            for fallback in self._backup_providers(primary):
                raw = fallback.generate_structured(system_prompt, user_prompt, timeout=timeout)
                if raw is not None:
                    break
        if raw is None or schema is None:
            return raw
        try:
            return schema.model_validate(raw)
        except Exception:
            return None

    def generate_with_tools(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        function_declarations: list[dict[str, Any]],
        history: list[dict[str, str]] | None = None,
        tool_exchanges: list[dict[str, Any]] | None = None,
        timeout: float = 16.0,
    ) -> tuple[list[dict[str, Any]], str]:
        primary = self._active_provider()
        calls, model = primary.generate_with_tools(
            system_prompt,
            user_prompt,
            function_declarations=function_declarations,
            history=history,
            tool_exchanges=tool_exchanges,
            timeout=timeout,
        )
        if calls:
            return calls, model
        for fallback in self._backup_providers(primary):
            fb_calls, fb_model = fallback.generate_with_tools(
                system_prompt,
                user_prompt,
                function_declarations=function_declarations,
                history=history,
                tool_exchanges=tool_exchanges,
                timeout=timeout,
            )
            if fb_calls:
                return fb_calls, fb_model
        return calls, model


model_gateway = ModelGateway()
