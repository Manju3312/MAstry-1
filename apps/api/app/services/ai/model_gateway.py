"""Unified Model Gateway: task-based routing, streaming normalization, cancellation, and token counting."""
from __future__ import annotations

from collections.abc import Iterator
from typing import Any, TypeVar

from pydantic import BaseModel

from app.integrations.gemini import GeminiResult
from app.services.ai.provider_registry import (
    ModelProvider,
    cancellation_registry,
    get_primary_provider,
)
from app.services.ai.token_manager import estimate_tokens as _est_tokens

T = TypeVar("T", bound=BaseModel)

# Task-aware generation profiles (temperature & output budget).
_TASK_PROFILES: dict[str, tuple[float, int]] = {
    "chat": (0.4, 2048),
    "general": (0.45, 2048),
    "coding": (0.15, 2800),
    "math": (0.1, 2048),
    "reasoning": (0.2, 2400),
    "tutor": (0.35, 2200),
    "exam": (0.25, 2200),
    "resume": (0.2, 2400),
    "research": (0.25, 2400),
    "summary": (0.15, 512),
    "tool_routing": (0.1, 512),
}


class ModelGateway:
    """Single gateway through which all MAstry AI capabilities invoke LLMs."""

    def __init__(self, provider: ModelProvider | None = None) -> None:
        self._provider = provider or get_primary_provider()

    def _profile(self, task_type: str, temperature: float | None, max_output_tokens: int | None) -> tuple[float, int]:
        def_temp, def_max = _TASK_PROFILES.get(task_type, _TASK_PROFILES["chat"])
        return (
            def_temp if temperature is None else temperature,
            def_max if max_output_tokens is None else max_output_tokens,
        )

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
        return self._provider.generate(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temp,
            max_output_tokens=max_tok,
            timeout=timeout,
        )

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
        try:
            for delta, model in self._provider.generate_stream(
                system_prompt,
                user_prompt,
                history=history,
                temperature=temp,
                max_output_tokens=max_tok,
                timeout=timeout,
                usage_out=usage_out,
                meta_out=meta_out,
            ):
                if cancel_ev is not None and cancel_ev.is_set():
                    if meta_out is not None:
                        meta_out["cancelled"] = True
                        meta_out["complete"] = False
                    break
                yield delta, model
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
        raw = self._provider.generate_structured(system_prompt, user_prompt, timeout=timeout)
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
        return self._provider.generate_with_tools(
            system_prompt,
            user_prompt,
            function_declarations=function_declarations,
            history=history,
            tool_exchanges=tool_exchanges,
            timeout=timeout,
        )


model_gateway = ModelGateway()
