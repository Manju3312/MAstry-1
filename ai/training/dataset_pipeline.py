"""Unified JSONL dataset validation, governance gating, deduplication, and stratified splitting."""
from __future__ import annotations

import hashlib
import json
import random
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from ai.training.schema import ALLOWED_COMMERCIAL_LICENSES, TrainingRecord


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def _content_fingerprint(rec: TrainingRecord) -> str:
    payload = f"{rec.task_category}|{_normalize_text(rec.input)}|{_normalize_text(rec.expected_output)}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _looks_like_unredacted_pii(text: str) -> bool:
    """Heuristic safety check flagging obvious personal emails/phones in supposed PII-free rows."""
    if re.search(r"\b[A-Za-z0-9._%+-]+@(gmail|yahoo|outlook|hotmail)\.com\b", text, re.I):
        return True
    if re.search(r"(?<!\d)(?:\+91[- ]?)?[6-9]\d{9}(?!\d)", text):
        return True
    return False


def validate_and_split_dataset(
    input_jsonl: Path,
    output_dir: Path,
    *,
    train_ratio: float = 0.8,
    val_ratio: float = 0.1,
    seed: int = 42,
    require_approved: bool = True,
    min_quality: float = 0.6,
) -> dict[str, Any]:
    """Validate, license-gate, PII-gate, deduplicate, and split one unified JSONL dataset."""
    output_dir.mkdir(parents=True, exist_ok=True)
    accepted: list[TrainingRecord] = []
    rejected_reasons: Counter[str] = Counter()
    seen_ids: set[str] = set()
    seen_hashes: set[str] = set()

    for line_no, raw_line in enumerate(input_jsonl.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw_line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
            rec = TrainingRecord.model_validate(obj)
        except Exception:
            rejected_reasons["schema_invalid"] += 1
            continue

        if rec.record_id in seen_ids:
            rejected_reasons["duplicate_id"] += 1
            continue
        if rec.source_license.strip().lower() not in ALLOWED_COMMERCIAL_LICENSES:
            rejected_reasons["disallowed_license"] += 1
            continue
        if rec.consent_status == "unconsented":
            rejected_reasons["unconsented"] += 1
            continue
        if rec.pii_classification == "contains_pii":
            rejected_reasons["contains_pii"] += 1
            continue
        if rec.pii_classification == "none" and (_looks_like_unredacted_pii(rec.input) or _looks_like_unredacted_pii(rec.expected_output)):
            rejected_reasons["suspected_pii_leak"] += 1
            continue
        if require_approved and rec.reviewer_status != "approved":
            rejected_reasons["not_approved"] += 1
            continue
        if rec.quality_score < min_quality:
            rejected_reasons["low_quality"] += 1
            continue

        fp = _content_fingerprint(rec)
        if fp in seen_hashes:
            rejected_reasons["duplicate_content"] += 1
            continue

        seen_ids.add(rec.record_id)
        seen_hashes.add(fp)
        accepted.append(rec)

    # Deterministic stratified split by task_category so every category appears across splits.
    by_cat: dict[str, list[TrainingRecord]] = defaultdict(list)
    for rec in accepted:
        by_cat[rec.task_category].append(rec)

    rng = random.Random(seed)
    splits: dict[str, list[TrainingRecord]] = {"train": [], "validation": [], "test": []}
    for cat in sorted(by_cat):
        bucket = list(by_cat[cat])
        rng.shuffle(bucket)
        n = len(bucket)
        if n <= 2:
            splits["train"].extend(bucket)
            continue
        n_train = max(1, int(round(n * train_ratio)))
        n_val = max(1, int(round(n * val_ratio))) if n >= 4 else 0
        if n_train + n_val >= n:
            n_val = max(0, n - n_train - 1)
        splits["train"].extend(bucket[:n_train])
        splits["validation"].extend(bucket[n_train : n_train + n_val])
        splits["test"].extend(bucket[n_train + n_val :])

    for split_name, rows in splits.items():
        out_path = output_dir / f"{split_name}.jsonl"
        out_path.write_text("\n".join(r.model_dump_json() for r in rows) + ("\n" if rows else ""), encoding="utf-8")

    report = {
        "input_file": str(input_jsonl),
        "accepted_total": len(accepted),
        "rejected_total": sum(rejected_reasons.values()),
        "rejected_breakdown": dict(rejected_reasons),
        "splits": {k: len(v) for k, v in splits.items()},
        "categories": dict(Counter(r.task_category for r in accepted)),
        "languages": dict(Counter(r.language for r in accepted)),
        "licenses": dict(Counter(r.source_license.lower() for r in accepted)),
        "domains": dict(Counter(r.domain for r in accepted)),
        "seed": seed,
    }
    (output_dir / "quality_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report
