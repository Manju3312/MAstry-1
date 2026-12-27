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
        preferred_models: list[str] | None = None,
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
        preferred_models: list[str] | None = None,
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
    """Primary MHAstry AI provider backed by the hardened Gemini client."""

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
        preferred_models: list[str] | None = None,
    ) -> GeminiResult:
        return gemini_generate(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            timeout=timeout,
            preferred_models=preferred_models,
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
        preferred_models: list[str] | None = None,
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
            preferred_models=preferred_models,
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


from app.integrations.groq_client import (
    groq_configured,
    groq_generate,
    groq_generate_json,
    groq_generate_stream,
    groq_request_tool_calls,
)


class GroqProvider(ModelProvider):
    """Ultra-fast Groq Cloud provider (gpt-oss-120b / qwen3.8-27b / gpt-oss-20b)."""

    name = "groq"

    def is_configured(self) -> bool:
        return groq_configured()

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 30.0,
        preferred_models: list[str] | None = None,
    ) -> GeminiResult:
        return groq_generate(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            timeout=timeout,
            preferred_models=preferred_models,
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
        preferred_models: list[str] | None = None,
    ) -> Iterator[tuple[str, str]]:
        return groq_generate_stream(
            system_prompt,
            user_prompt,
            history=history,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            timeout=timeout,
            usage_out=usage_out,
            meta_out=meta_out,
            preferred_models=preferred_models,
        )

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        timeout: float = 20.0,
    ) -> dict[str, Any] | None:
        return groq_generate_json(system_prompt, user_prompt, timeout=timeout)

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
        return groq_request_tool_calls(
            system_prompt,
            user_prompt,
            function_declarations=function_declarations,
            history=history,
            tool_exchanges=tool_exchanges,
            timeout=timeout,
        )


from app.integrations.cohere_client import (
    cohere_configured,
    cohere_generate,
    cohere_generate_json,
    cohere_generate_stream,
    cohere_request_tool_calls,
)


class CohereProvider(ModelProvider):
    """Enterprise Cohere Command A v2 provider (failover & structured tasks)."""

    name = "cohere"

    def is_configured(self) -> bool:
        return cohere_configured()

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 30.0,
        preferred_models: list[str] | None = None,
    ) -> GeminiResult:
        return cohere_generate(
            system_prompt, user_prompt, history=history,
            temperature=temperature, max_output_tokens=max_output_tokens,
            timeout=timeout, preferred_models=preferred_models,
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
        preferred_models: list[str] | None = None,
    ) -> Iterator[tuple[str, str]]:
        return cohere_generate_stream(
            system_prompt, user_prompt, history=history,
            temperature=temperature, max_output_tokens=max_output_tokens,
            timeout=timeout, usage_out=usage_out, meta_out=meta_out,
            preferred_models=preferred_models,
        )

    def generate_structured(self, system_prompt: str, user_prompt: str, *, timeout: float = 20.0) -> dict[str, Any] | None:
        return cohere_generate_json(system_prompt, user_prompt, timeout=timeout)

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
        return cohere_request_tool_calls(
            system_prompt, user_prompt, function_declarations=function_declarations,
            history=history, tool_exchanges=tool_exchanges, timeout=timeout,
        )


from app.integrations.self_hosted_client import (
    self_hosted_configured,
    self_hosted_generate,
    self_hosted_generate_json,
    self_hosted_generate_stream,
    self_hosted_request_tool_calls,
)


class SelfHostedProvider(ModelProvider):
    """MHAstry-owned open-weight LLM runtime (vLLM / SGLang / Ollama OpenAI-compatible)."""

    name = "self_hosted"

    def is_configured(self) -> bool:
        return self_hosted_configured()

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        history: list[dict[str, str]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 2048,
        timeout: float = 60.0,
        preferred_models: list[str] | None = None,
    ) -> GeminiResult:
        return self_hosted_generate(
            system_prompt, user_prompt, history=history,
            temperature=temperature, max_output_tokens=max_output_tokens,
            timeout=timeout, preferred_models=preferred_models,
        )

    def generate_stream(
        self,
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
    ) -> Iterator[tuple[str, str]]:
        return self_hosted_generate_stream(
            system_prompt, user_prompt, history=history,
            temperature=temperature, max_output_tokens=max_output_tokens,
            timeout=timeout, usage_out=usage_out, meta_out=meta_out,
            preferred_models=preferred_models,
        )

    def generate_structured(self, system_prompt: str, user_prompt: str, *, timeout: float = 40.0) -> dict[str, Any] | None:
        return self_hosted_generate_json(system_prompt, user_prompt, timeout=timeout)

    def generate_with_tools(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        function_declarations: list[dict[str, Any]],
        history: list[dict[str, str]] | None = None,
        tool_exchanges: list[dict[str, Any]] | None = None,
        timeout: float = 30.0,
    ) -> tuple[list[dict[str, Any]], str]:
        return self_hosted_request_tool_calls(
            system_prompt, user_prompt, function_declarations=function_declarations,
            history=history, tool_exchanges=tool_exchanges, timeout=timeout,
        )


def get_primary_provider() -> ModelProvider:
    pref = (getattr(settings, "ai_primary_provider", "groq") or "groq").strip().lower()
    if pref == "self_hosted" and self_hosted_configured():
        return SelfHostedProvider()
    if pref == "cohere" and cohere_configured():
        return CohereProvider()
    if pref == "gemini" and gemini_configured():
        return GeminiProvider()
    if self_hosted_configured():
        return SelfHostedProvider()
    if groq_configured():
        return GroqProvider()
    if cohere_configured():
        return CohereProvider()
    return GeminiProvider()


def get_fallback_providers() -> list[ModelProvider]:
    primary_name = get_primary_provider().name
    candidates: list[ModelProvider] = []
    if self_hosted_configured() and primary_name != "self_hosted":
        candidates.append(SelfHostedProvider())
    if cohere_configured() and primary_name != "cohere":
        candidates.append(CohereProvider())
    if gemini_configured() and primary_name != "gemini":
        candidates.append(GeminiProvider())
    if groq_configured() and primary_name != "groq":
        candidates.append(GroqProvider())
    return candidates


def get_fallback_provider() -> ModelProvider | None:
    fbs = get_fallback_providers()
    return fbs[0] if fbs else None


def list_configured_providers() -> list[str]:
    configured: list[str] = []
    if self_hosted_configured():
        configured.append("self_hosted")
    if groq_configured():
        configured.append("groq")
    if cohere_configured():
        configured.append("cohere")
    if gemini_configured():
        configured.append("gemini")
    if settings.llm_api_key:
        configured.append("openai_compatible")
    return configured
