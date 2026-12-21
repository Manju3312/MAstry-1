"""Token estimation, context-window budget slicing, and cost accounting."""
from __future__ import annotations

import math
from dataclasses import dataclass

from app.integrations.gemini import estimate_cost_usd

# Default configurable token budgets (conservative to stay fast and cost-efficient across providers).
DEFAULT_CONTEXT_TOKENS = 16_000
DEFAULT_RESERVED_OUTPUT_TOKENS = 2_048
SYSTEM_MAX_TOKENS = 4_000
MEMORY_MAX_TOKENS = 800
KNOWLEDGE_MAX_TOKENS = 2_200
HISTORY_MAX_TOKENS = 4_500
SUMMARY_MAX_TOKENS = 600


def estimate_tokens(text: str | None) -> int:
    """Fast provider-agnostic token estimate (~4 chars/token, slightly higher for non-ASCII/code)."""
    if not text:
        return 0
    ascii_chars = sum(1 for ch in text if ord(ch) < 128)
    non_ascii = len(text) - ascii_chars
    # Non-ASCII scripts (e.g. Telugu) tokenize more densely (~2 chars/token).
    return max(1, math.ceil(ascii_chars / 4.0 + non_ascii / 2.0))


def truncate_to_tokens(text: str, max_tokens: int) -> str:
    if not text or max_tokens <= 0:
        return ""
    if estimate_tokens(text) <= max_tokens:
        return text
    # Approximate safe character budget, then refine once.
    approx_chars = max_tokens * 3
    trimmed = text[:approx_chars]
    while estimate_tokens(trimmed) > max_tokens and len(trimmed) > 32:
        trimmed = trimmed[: int(len(trimmed) * 0.85)]
    return trimmed.rstrip()


@dataclass(frozen=True)
class ContextBudget:
    total_tokens: int = DEFAULT_CONTEXT_TOKENS
    reserved_output_tokens: int = DEFAULT_RESERVED_OUTPUT_TOKENS
    system_budget: int = SYSTEM_MAX_TOKENS
    memory_budget: int = MEMORY_MAX_TOKENS
    knowledge_budget: int = KNOWLEDGE_MAX_TOKENS
    history_budget: int = HISTORY_MAX_TOKENS
    summary_budget: int = SUMMARY_MAX_TOKENS

    @property
    def input_limit(self) -> int:
        return max(1024, self.total_tokens - self.reserved_output_tokens)


def trim_history_to_budget(
    history: list[dict[str, str]],
    max_tokens: int = HISTORY_MAX_TOKENS,
    max_turns: int = 20,
) -> list[dict[str, str]]:
    """Keep the most recent messages that fit inside max_tokens, preserving order."""
    if not history or max_tokens <= 0:
        return []
    kept: list[dict[str, str]] = []
    used = 0
    for msg in reversed(history[-max_turns:]):
        cost = estimate_tokens(msg.get("content", "")) + 6
        if kept and used + cost > max_tokens:
            break
        kept.append(msg)
        used += cost
    kept.reverse()
    return kept


def compute_request_cost(model: str | None, prompt_tokens: int, completion_tokens: int) -> float:
    return estimate_cost_usd(model, prompt_tokens, completion_tokens)
