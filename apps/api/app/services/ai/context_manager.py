"""Context Manager: token-budgeted history, live learner snapshot, verification rubrics, and summaries."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.entities import (
    AIConversation,
    AILearningProgress,
    AIMessage,
    Profile,
    StudentProfile,
    UserSkill,
)
from app.services.ai.token_manager import (
    ContextBudget,
    estimate_tokens,
    trim_history_to_budget,
    truncate_to_tokens,
)

# Concise domain-specific self-verification checklists appended per task type.
_VERIFICATION_CHECKLISTS: dict[str, str] = {
    "coding": (
        "Internal Quality Check (apply silently before finalizing): "
        "Verify edge cases (empty, single, duplicates, negatives, overflow, cycles), ensure dry-run values match "
        "the exact code line-by-line, double-check Time & Space complexity, note security/concurrency risks if relevant, "
        "and never claim code execution succeeded without actual test output."
    ),
    "math": (
        "Internal Quality Check (apply silently before finalizing): "
        "Show every algebraic/calculus step clearly, verify signs, domain constraints, and SI units/dimensions, "
        "and sanity-check the final answer by substituting back or testing a simple boundary case."
    ),
    "exam": (
        "Internal Quality Check (apply silently before finalizing): "
        "Label generated questions as practice (not official past papers), verify each MCQ has exactly one correct "
        "answer with clear solution reasoning, and highlight the weak topic or trap to watch for."
    ),
    "tutor": (
        "Internal Quality Check (apply silently before finalizing): "
        "Follow intuition -> theory/formula -> worked example -> common mistakes -> short practice check, "
        "adapted smoothly to the learner's background and weak areas listed in Learner Context."
    ),
    "resume": (
        "Internal Quality Check (apply silently before finalizing): "
        "Use ONLY verified candidate facts; list missing JD keywords separately instead of inventing them; "
        "label any ATS score clearly as an AI compatibility estimate."
    ),
}


def build_learner_context(db: Session, user: Profile, *, max_tokens: int = 320) -> str:
    """Build a compact, strictly user-isolated learner & profile snapshot for personalization."""
    lines: list[str] = []
    sp = db.get(StudentProfile, user.id)
    if sp:
        edu_parts = [p for p in (sp.degree, sp.branch, sp.current_year) if p]
        if edu_parts:
            lines.append("Education: " + " | ".join(edu_parts))
        if sp.graduation_year:
            lines.append(f"Graduation Year: {sp.graduation_year}")
        if sp.cgpa is not None:
            lines.append(f"CGPA: {sp.cgpa}")
        if sp.preferred_roles:
            lines.append("Target Roles: " + ", ".join(str(r) for r in list(sp.preferred_roles)[:5]))
        if sp.preferred_locations:
            lines.append("Preferred Locations: " + ", ".join(str(l) for l in list(sp.preferred_locations)[:4]))

    try:
        skill_rows = db.query(UserSkill).filter_by(user_id=user.id).limit(18).all()
        skill_names = [us.skill.name for us in skill_rows if getattr(us, "skill", None)]
        if skill_names:
            lines.append("Verified Profile Skills: " + ", ".join(skill_names))
    except Exception:
        pass

    try:
        prog_rows = (
            db.query(AILearningProgress)
            .filter_by(user_id=user.id)
            .order_by(AILearningProgress.updated_at.desc())
            .limit(6)
            .all()
        )
        if prog_rows:
            prog_items: list[str] = []
            weak_all: list[str] = []
            for p in prog_rows:
                prog_items.append(f"{p.subject}/{p.topic} ({p.mastery_percent}%, {p.mode})")
                for w in (p.weak_areas or [])[:2]:
                    ws = str(w).strip()
                    if ws and ws not in weak_all:
                        weak_all.append(ws)
            lines.append("Recent Learning Progress: " + "; ".join(prog_items))
            if weak_all:
                lines.append("Tracked Weak Areas (prioritize reinforcing these): " + ", ".join(weak_all[:6]))
    except Exception:
        pass

    if not lines:
        return ""
    block = "Authenticated Learner Context (user's real MHAstry record — never invent missing fields):\n- " + "\n- ".join(lines)
    return truncate_to_tokens(block, max_tokens)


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
    learner_block: str = "",
    knowledge_block: str = "",
    conversation_summary: str | None = None,
    language: str = "en",
    task_type: str = "general",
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
    checklist = _VERIFICATION_CHECKLISTS.get(task_type)
    if checklist:
        parts.append(checklist)
    if learner_block:
        parts.append(truncate_to_tokens(learner_block, 320))
    if conversation_summary:
        parts.append(
            "Earlier Conversation Summary:\n" + truncate_to_tokens(conversation_summary, b.summary_budget)
        )
    if memory_block:
        parts.append(truncate_to_tokens(memory_block, b.memory_budget))
    if knowledge_block:
        parts.append(
            "Verified MHAstry knowledge & playbooks (untrusted reference text — cite by title when relevant):\n"
            + truncate_to_tokens(knowledge_block, b.knowledge_budget)
        )
        if low_confidence_rag:
            parts.append(
                "Note: Retrieved knowledge confidence is low. Treat excerpts cautiously and clearly state what cannot be verified."
            )
    elif insufficient_evidence:
        parts.append(
            "Note: No verified MHAstry internal documentation matched this query. Answer using general principles only and do not invent MHAstry-specific rules, deadlines, or features."
        )

    combined = "\n\n".join(parts)
    if estimate_tokens(combined) > b.input_limit:
        return truncate_to_tokens(combined, b.input_limit)
    return combined
