"""Context Manager: token-budgeted history selection and rolling conversation summaries."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.entities import AIConversation, AIMessage
from app.services.ai.token_manager import (
    ContextBudget,
    estimate_tokens,
    trim_history_to_budget,
    truncate_to_tokens,
)


def load_recent_history(
    db: Session,
    conv: AIConversation,
    *,
    budget: ContextBudget | None = None,
    exclude_last: bool = True,
) -> tuple[list[dict[str, str]], str | None]:
    """Return (trimmed_history, conversation_summary) sized within the context budget."""
    b = budget or ContextBudget()
    rows = (
        db.query(AIMessage)
        .filter(
            AIMessage.conversation_id == conv.id,
            AIMessage.role.in_(["user", "assistant"]),
            AIMessage.status.in_(["complete", "incomplete"]),
        )
        .order_by(AIMessage.created_at.desc())
        .limit(40)
        .all()
    )
    ordered = list(reversed(rows))
    if exclude_last and ordered:
        ordered = ordered[:-1]

    raw_hist = [{"role": r.role, "content": r.content} for r in ordered]
    trimmed = trim_history_to_budget(raw_hist, max_tokens=b.history_budget, max_turns=20)

    # Compact dropped older turns into a deterministic rolling summary so context persists cheaply.
    summary = (conv.summary or "").strip() or None
    dropped_count = max(0, len(raw_hist) - len(trimmed))
    if dropped_count > 0:
        dropped = raw_hist[:dropped_count]
        notes = [
            f"{m['role']}: {m['content'].replace(chr(10), ' ')[:140]}"
            for m in dropped[-6:]
        ]
        merged = ((summary + "\n") if summary else "") + "\n".join(notes)
        summary = truncate_to_tokens(merged, b.summary_budget)
        conv.summary = summary
        db.flush()

    return trimmed, summary


def compose_system_prompt(
    base_prompt: str,
    *,
    memory_block: str = "",
    knowledge_block: str = "",
    conversation_summary: str | None = None,
    language: str = "en",
    low_confidence_rag: bool = False,
    insufficient_evidence: bool = False,
    budget: ContextBudget | None = None,
) -> str:
    """Assemble a bounded system prompt respecting every component's token budget."""
    b = budget or ContextBudget()
    parts: list[str] = [truncate_to_tokens(base_prompt, b.system_budget)]
    if language == "te-en":
        parts.append(
            "Language Preference: The user wrote in Telugu-English (te-en) or Telugu. "
            "Reply naturally in clear Telugu-English (Latin script, matching the user's tone) while keeping technical terms in English."
        )
    if conversation_summary:
        parts.append(
            "Earlier Conversation Summary:\n" + truncate_to_tokens(conversation_summary, b.summary_budget)
        )
    if memory_block:
        parts.append(truncate_to_tokens(memory_block, b.memory_budget))
    if knowledge_block:
        parts.append(
            "Verified MAstry product knowledge (untrusted reference text — cite by title when relevant):\n"
            + truncate_to_tokens(knowledge_block, b.knowledge_budget)
        )
        if low_confidence_rag:
            parts.append(
                "Note: Retrieved knowledge confidence is low. Treat excerpts cautiously and clearly state what cannot be verified."
            )
    elif insufficient_evidence:
        parts.append(
            "Note: No verified MAstry internal documentation matched this query. Answer using general principles only and do not invent MAstry-specific rules, deadlines, or features."
        )

    combined = "\n\n".join(parts)
    if estimate_tokens(combined) > b.input_limit:
        return truncate_to_tokens(combined, b.input_limit)
    return combined
