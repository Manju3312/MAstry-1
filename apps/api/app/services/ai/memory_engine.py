"""Controlled Memory Engine: validation, deduplication, expiry, extraction, and strict isolation."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import AILearningProgress, AIMemoryItem
from app.services.ai.token_manager import truncate_to_tokens

VALID_CATEGORIES = {
    "preference",
    "goal",
    "learning",
    "project",
    "profile_fact",
    "task_context",
    "skill",
}
VALID_PROVENANCE = {"verified", "user_stated", "inferred"}

# Explicit user statements safe to suggest/extract as candidate-approved memory candidates.
_EXPLICIT_MEMORY_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("goal", "Target Role", re.compile(r"\b(?:my target role is|i want to become|i am targeting|preparing for)\s+([A-Za-z][A-Za-z0-9\s/&+-]{2,60})", re.I)),
    ("preference", "Preferred Location", re.compile(r"\b(?:i prefer working in|my preferred location is|prefer jobs in)\s+([A-Za-z][A-Za-z0-9\s,/-]{2,50})", re.I)),
    ("preference", "Preferred Language", re.compile(r"\b(?:explain in|reply in|teach me in)\s+(telugu-english|te-en|telugu|english|simple english)\b", re.I)),
]


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def normalize_category(category: str | None) -> str:
    cat = (category or "goal").strip().lower()
    return cat if cat in VALID_CATEGORIES else "goal"


def normalize_provenance(provenance: str | None) -> str:
    prov = (provenance or "user_stated").strip().lower()
    return prov if prov in VALID_PROVENANCE else "user_stated"


def upsert_memory(
    db: Session,
    user_id: str,
    *,
    category: str,
    memory_key: str,
    memory_value: str,
    provenance: str = "user_stated",
    confidence: float = 0.90,
    expires_at: datetime | None = None,
) -> AIMemoryItem:
    """Create or update an active memory entry deduplicated by (user_id, LOWER(memory_key))."""
    clean_cat = normalize_category(category)
    clean_prov = normalize_provenance(provenance)
    clean_key = memory_key.strip()[:160]
    clean_val = memory_value.strip()[:2000]
    # Never let inferred memory claim full verified confidence.
    clamped_conf = max(0.0, min(1.0, float(confidence)))
    if clean_prov == "inferred":
        clamped_conf = min(clamped_conf, 0.75)

    existing = (
        db.query(AIMemoryItem)
        .filter(
            AIMemoryItem.user_id == user_id,
            AIMemoryItem.is_active.is_(True),
            func.lower(AIMemoryItem.memory_key) == clean_key.lower(),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if existing:
        # Protect verified/user-stated facts from being silently overwritten by lower-trust inferred memory.
        if clean_prov == "inferred" and existing.provenance in {"verified", "user_stated"}:
            return existing
        existing.memory_key = clean_key
        existing.memory_value = clean_val
        existing.category = clean_cat
        existing.provenance = clean_prov
        existing.confidence = clamped_conf
        existing.expires_at = expires_at
        existing.updated_at = now
        return existing

    row = AIMemoryItem(
        user_id=user_id,
        category=clean_cat,
        memory_key=clean_key,
        memory_value=clean_val,
        provenance=clean_prov,
        confidence=clamped_conf,
        expires_at=expires_at,
        is_active=True,
    )
    db.add(row)
    return row


def expire_stale_memories(db: Session, user_id: str) -> int:
    """Deactivate expired memories for one user without deleting audit history."""
    now = datetime.now(timezone.utc)
    rows = db.query(AIMemoryItem).filter_by(user_id=user_id, is_active=True).all()
    expired = 0
    for row in rows:
        exp = _as_utc(row.expires_at)
        if exp is not None and exp <= now:
            row.is_active = False
            row.updated_at = now
            expired += 1
    if expired:
        db.flush()
    return expired


def extract_memory_candidates(message: str) -> list[dict[str, Any]]:
    """Conservatively detect explicit user-stated preferences/goals (never stores random chat)."""
    candidates: list[dict[str, Any]] = []
    text = (message or "").strip()
    if len(text) < 10:
        return candidates
    for category, key, pat in _EXPLICIT_MEMORY_PATTERNS:
        match = pat.search(text)
        if match:
            val = match.group(1).strip(" .,!?;:")
            if 2 <= len(val) <= 80:
                candidates.append({
                    "category": category,
                    "memory_key": key,
                    "memory_value": val,
                    "provenance": "user_stated",
                    "confidence": 0.85,
                })
    return candidates


def list_active_memories(db: Session, user_id: str, limit: int = 20) -> list[AIMemoryItem]:
    expire_stale_memories(db, user_id)
    return (
        db.query(AIMemoryItem)
        .filter_by(user_id=user_id, is_active=True)
        .order_by(AIMemoryItem.updated_at.desc())
        .limit(limit)
        .all()
    )


def consolidate_duplicates(db: Session, user_id: str) -> int:
    """Merge duplicate active keys keeping the highest-trust/most-recent value."""
    trust_rank = {"verified": 3, "user_stated": 2, "inferred": 1}
    rows = (
        db.query(AIMemoryItem)
        .filter_by(user_id=user_id, is_active=True)
        .order_by(AIMemoryItem.updated_at.desc())
        .all()
    )
    best_by_key: dict[str, AIMemoryItem] = {}
    deactivated = 0
    for row in rows:
        k = row.memory_key.strip().lower()
        prev = best_by_key.get(k)
        if prev is None:
            best_by_key[k] = row
            continue
        if trust_rank.get(row.provenance, 0) > trust_rank.get(prev.provenance, 0):
            prev.is_active = False
            best_by_key[k] = row
        else:
            row.is_active = False
        deactivated += 1
    if deactivated:
        db.flush()
    return deactivated


def build_memory_context(db: Session, user_id: str, *, max_tokens: int = 800) -> str:
    """Format strictly user-isolated active memory & learning progress inside token budget."""
    mems = list_active_memories(db, user_id, limit=12)
    progs = (
        db.query(AILearningProgress)
        .filter_by(user_id=user_id)
        .order_by(AILearningProgress.updated_at.desc())
        .limit(6)
        .all()
    )
    lines: list[str] = []
    if mems:
        lines.append("Approved Personal Memory (isolated to this user — inferred items are NOT verified facts):")
        for m in mems:
            conf = float(m.confidence) if m.confidence is not None else 0.90
            lines.append(
                f"- [{m.category}/{m.provenance} conf={conf:.2f}] {m.memory_key}: {m.memory_value[:240]}"
            )
    if progs:
        lines.append("Recent Learning Progress:")
        for p in progs:
            lines.append(f"- {p.subject} — {p.topic} ({p.mode}, {p.mastery_percent}% mastery)")
    return truncate_to_tokens("\n".join(lines), max_tokens)


def serialize_memory(m: AIMemoryItem) -> dict[str, Any]:
    return {
        "id": m.id,
        "category": m.category,
        "memory_key": m.memory_key,
        "memory_value": m.memory_value,
        "provenance": m.provenance,
        "confidence": float(m.confidence) if m.confidence is not None else 0.90,
        "expires_at": m.expires_at.isoformat() if m.expires_at else None,
        "is_active": m.is_active,
        "updated_at": m.updated_at.isoformat() if m.updated_at else None,
    }
