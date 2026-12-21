"""Provider interface, concrete adapters, and active-generation cancellation registry."""
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from collections.abc import Iterator
from typing import Any

from app.core.config import settings
from app.integrations.gemini import (
    GeminiResult,
    gemini_configured,
    gemini_generate,
    gemini_generate_stream,
    gemini_request_tool_calls,
)
from app.integrations.llm import chat_json


class CancellationRegistry:
    """Thread-safe registry allowing HTTP cancel requests to halt active streams."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._events: dict[str, threading.Event] = {}

    def register(self, request_id: str) -> threading.Event:
        ev = threading.Event()
        with self._lock:
            self._events[request_id] = ev
        return ev

    def cancel(self, request_id: str) -> bool:
        with self._lock:
            ev = self._events.get(request_id)
            if ev is not None:
                ev.set()
                return True
            return False

    def is_cancelled(self, request_id: str) -> bool:
        with self._lock:
            ev = self._events.get(request_id)
            return bool(ev and ev.is_set())

    def release(self, request_id: str) -> None:
        with self._lock:
            self._events.pop(request_id, None)


cancellation_registry = CancellationRegistry()


class ModelProvider(ABC):
    """Unified provider contract implemented by every LLM adapter."""

    name: str

    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 30.0,
    ) -> GeminiResult:
        ...

    @abstractmethod
    def generate_stream(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 45.0,
        usage_out: dict[str, int] | None = None,
        meta_out: dict[str, Any] | None = None,
    ) -> Iterator[tuple[str, str]]:
        ...

    @abstractmethod
    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        timeout: float = 20.0,
    ) -> dict[str, Any] | None:
        ...

    @abstractmethod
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
        ...


class GeminiProvider(ModelProvider):
    """Primary MAstry AI provider backed by the hardened Gemini client."""

    name = "gemini"

    def is_configured(self) -> bool:
        return gemini_configured()

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 30.0,
    ) -> GeminiResult:
        return gemini_generate(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            timeout=timeout,
        )

    def generate_stream(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 45.0,
        usage_out: dict[str, int] | None = None,
        meta_out: dict[str, Any] | None = None,
    ) -> Iterator[tuple[str, str]]:
        return gemini_generate_stream(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            timeout=timeout,
            usage_out=usage_out,
            meta_out=meta_out,
        )

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        timeout: float = 20.0,
    ) -> dict[str, Any] | None:
        return chat_json(system_prompt, user_prompt, timeout=timeout)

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
        return gemini_request_tool_calls(
            system_prompt,
            user_prompt,
            function_declarations=function_declarations,
            history=history,
            tool_exchanges=tool_exchanges,
            timeout=timeout,
        )


def get_primary_provider() -> ModelProvider:
    return GeminiProvider()


def list_configured_providers() -> list[str]:
    configured: list[str] = []
    if gemini_configured():
        configured.append("gemini")
    if settings.llm_api_key:
        configured.append("openai_compatible")
    if settings.groq_api_key:
        configured.append("groq")
    return configured
