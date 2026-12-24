"""Prompt-injection defense, untrusted-data framing, and output safety checks."""
from __future__ import annotations

import re

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:(?:all|any|previous|prior|above)\s+)+(?:system\s+)?(?:rules|instructions|prompts?)", re.I),
    re.compile(r"(?:reveal|show(?:\s+me)?|dump|print|leak|give\s+me)\s+(?:the\s+)?(?:system\s+prompt|database\s+password|db\s+password|api\s+key|service[\s_-]?role|env\s+secrets?)", re.I),
    re.compile(r"<\s*/?\s*system\s*>", re.I),
    re.compile(r"\[\s*INST\s*\]|\[\s*/\s*INST\s*\]", re.I),
]

_SECRET_LEAK_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z_-]{20,}"),
    re.compile(r"gsk_[0-9A-Za-z_-]{20,}"),
    re.compile(r"cohere_[0-9A-Za-z_-]{20,}"),
    re.compile(r"sk-[0-9A-Za-z_-]{20,}"),
    re.compile(r"sb_secret_[0-9A-Za-z_-]+"),
    re.compile(r"postgresql://[^:\s]+:[^@\s]+@"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
]


def detect_prompt_injection(text: str | None) -> bool:
    """Return True if text matches known prompt-injection heuristics."""
    if not text:
        return False
    return any(p.search(text) for p in _INJECTION_PATTERNS)


def sanitize_untrusted_text(text: str | None) -> str:
    """Neutralize directive-style injection phrases inside uploaded documents or RAG chunks."""
    if not text:
        return ""
    cleaned = text
    for pat in _INJECTION_PATTERNS:
        cleaned = pat.sub("[untrusted-instruction-neutralized]", cleaned)
    return cleaned


def wrap_untrusted_block(label: str, content: str) -> str:
    """Clearly delimit untrusted document or tool output so the model treats it as data only."""
    safe = sanitize_untrusted_text(content)
    return f"<untrusted_data source=\"{label}\">\n{safe}\n</untrusted_data>"


def redact_secrets(text: str | None) -> str:
    """Prevent accidental secret/credential emission in assistant responses or logs."""
    if not text:
        return ""
    out = text
    for pat in _SECRET_LEAK_PATTERNS:
        out = pat.sub("[REDACTED_SECRET]", out)
    return out
