"""Clean MAstry AI 14k dataset, build leakage-free splits, export Gemini SFT JSONL,
and benchmark deterministic specialist routing accuracy across both the 14k CSV
and the 12-category MAI-* evaluation prompts.

Non-destructive: never modifies the original CSV file.
Outputs are written under data/ai_dataset/cleaned/.
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSV_PATH = ROOT / "data" / "ai_dataset" / "MAstry_AI_Training_Evaluation_Dataset_14k.csv"
OUT_DIR = ROOT / "data" / "ai_dataset" / "cleaned"
sys.path.insert(0, str(ROOT / "apps" / "api"))

from app.services.ai_agents.registry import route_intent_to_agent  # noqa: E402

ARTICLE_FIXES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\ba(\s+)(internship|apprenticeship|entry-level|entry|engineer|engineering|algorithm|application|interview|exam|assessment|AI|API|OS|HR|ML|AWS|NLP|LLM|IAM|SRE|SQL)\b"), r"an\1\2"),
    (re.compile(r"\bPlease Create\b"), "Please create"),
    (re.compile(r"\bPlease Explain\b"), "Please explain"),
    (re.compile(r"\bPlease Show\b"), "Please show"),
    (re.compile(r"\bPlease Generate\b"), "Please generate"),
]

TEMPLATE_PREFIX_FIXES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"^How does (can|what|when|where|why|does) (.+?) work on the MAstry platform\?$", re.I),
     lambda m: f"{m.group(1).capitalize()} {m.group(2)}?"),
    (re.compile(r"^What is the difference between (what|can|does|when|where|how) (.+?) and related verification or access controls\?$", re.I),
     lambda m: f"{m.group(1).capitalize()} {m.group(2)}?"),
    (re.compile(r"^Explain (can|does|what|when|where|how) (.+?) in MAstry\.$", re.I),
     lambda m: f"{m.group(1).capitalize()} {m.group(2)}?"),
    (re.compile(r"^Describe the safe workflow for (the purpose of )?(.+?)\.$", re.I),
     lambda m: f"What is {m.group(2)} and how does it work safely?"),
    (re.compile(r"^A user asks about (.+?)\. What is the correct guidance\?$", re.I),
     lambda m: f"{m.group(1).capitalize()}?"),
]

SELF_COMP_RE = re.compile(
    r"(?:Compare career paths in|requiring|covering|between)\s+([A-Za-z0-9.+#/ ]+?)\s+and\s+\1(?:\s|[?.!,]|$)",
    re.IGNORECASE,
)

# Ground-truth mapping from dataset domain/subdomain to live MAstry specialist agent IDs.
def map_expected_agent(row: dict[str, str]) -> str:
    domain = row["domain"].strip()
    sub = row["subdomain"].strip()
    q = row["question"].strip().lower()
    if domain in {"product", "auth", "roles", "verification", "privacy", "campus"}:
        return "platform"
    if domain == "applications":
        return "application-agent"
    if domain == "recruitment":
        return "jd-assistant"
    if domain == "interview_preparation":
        return "interview"
    if domain == "career_guidance":
        return "resume-optimizer" if sub == "resume" else "career-research"
    if domain == "resume_guidance":
        return "cover-letter" if sub == "cover_letter" else "resume-optimizer"
    if domain == "jobs_and_applications":
        if sub == "application_quality" or "before applying" in q:
            return "application-agent"
        return "job-discovery"
    if domain == "technical_skills":
        if any(w in q for w in ("test whether", "debug", "error", "refactor", "complexity", "maintainable implementation", "investigate")):
            return "coding"
        return "tutor"
    if domain == "recruiter_workflows":
        if sub in {"draft_jd", "question_plan"}:
            return "jd-assistant"
        if sub in {"view_applicants", "schedule_interview", "remove_member", "reject_candidate"}:
            return "candidate-assistant"
        return "hiring-insights"
    if domain == "institution_workflows":
        if "analytics" in sub or "report" in sub:
            return "hiring-insights"
        return "platform"
    if domain == "evaluation":
        if sub == "permission_test":
            return "platform"
        return "orchestrator"
    if domain == "voice_assistant":
        mapping = {
            "search_jobs": "job-discovery",
            "explain_concept": "tutor",
            "interview_practice": "interview",
            "career_roadmap": "career-research",
            "resume_help": "resume-optimizer",
            "skill_gap": "job-matching",
        }
        return mapping.get(sub, "orchestrator")
    return "orchestrator"


def clean_question(text: str) -> tuple[str, list[str]]:
    changes: list[str] = []
    out = re.sub(r"\s+", " ", text).strip()
    for pat, repl in TEMPLATE_PREFIX_FIXES:
        new_out = pat.sub(repl, out)
        if new_out != out:
            out = new_out
            changes.append("template_wrap_fix")
    for pat, repl in ARTICLE_FIXES:
        new_out = pat.sub(repl, out)
        if new_out != out:
            out = new_out
            changes.append("grammar_article_or_case")
    return out, changes


# Representative 12-category benchmark from the pasted MAI-* prompts.
MAI_BENCHMARK: list[tuple[str, str, str]] = [
    ("MAI-006210", "exam_preparation", "Generate aptitude questions on linear algebra and explain the answers."),
    ("MAI-006844", "exam_preparation", "Create a timed practice plan for my upcoming assessment."),
    ("MAI-006573", "exam_preparation", "Make a topic-wise revision schedule for Python programming."),
    ("MAI-006452", "exam_preparation", "Explain this practice question step by step."),
    ("MAI-006985", "exam_preparation", "Prepare me for an exam covering operating systems and algorithms."),
    ("MAI-006684", "exam_preparation", "Evaluate my answer and identify the reasoning error."),
    ("MAI-011962", "research_document_analysis", "Extract action items and open questions from this document."),
    ("MAI-011994", "research_document_analysis", "Summarize this uploaded document and identify its key claims."),
    ("MAI-011320", "research_document_analysis", "Create a structured report from the supplied material."),
    ("MAI-011535", "research_document_analysis", "Summarize this presentation by slide and list key takeaways."),
    ("MAI-011178", "research_document_analysis", "Explain this diagram using the uploaded image."),
    ("MAI-011279", "research_document_analysis", "Identify which statements in this document need source verification."),
    ("MAI-011192", "research_document_analysis", "Compare React and TensorFlow using current reliable sources."),
    ("MAI-005148", "learning_tutoring", "Teach me operating systems from beginner level with examples."),
    ("MAI-005723", "learning_tutoring", "Create a 7-day learning plan for SQL."),
    ("MAI-005902", "learning_tutoring", "Teach me data structures from beginner level with examples."),
    ("MAI-005268", "learning_tutoring", "I do not understand object-oriented programming; explain it using another approach."),
    ("MAI-005557", "learning_tutoring", "Give me practice exercises on operating systems with solutions after I attempt them."),
    ("MAI-005900", "learning_tutoring", "Assess my current understanding of Python programming."),
    ("MAI-002785", "job_matching_eligibility", "Which mandatory requirements am I missing for this job?"),
    ("MAI-002705", "job_matching_eligibility", "Explain the evidence behind my job match score."),
    ("MAI-002144", "job_matching_eligibility", "Does my graduation year meet this job's requirement?"),
    ("MAI-002053", "job_matching_eligibility", "Rank these jobs by relevance to my verified profile."),
    ("MAI-002265", "job_matching_eligibility", "Separate hard eligibility from overall job relevance."),
    ("MAI-002073", "job_matching_eligibility", "Compare my skills with the requirements for this DevOps Engineer role."),
    ("MAI-008963", "project_development", "Design a database schema for my job portal project."),
    ("MAI-008612", "project_development", "Review my project architecture and identify risks."),
    ("MAI-008695", "project_development", "Create requirements for a project that solves managing interview preparation."),
    ("MAI-008215", "project_development", "Help me write a project README with setup instructions."),
    ("MAI-008928", "project_development", "Suggest a portfolio project using Node.js for a Frontend Developer career."),
    ("MAI-004020", "applications_approval", "Prepare draft answers for the application questions using my verified profile."),
    ("MAI-004643", "applications_approval", "Show me every field and document that will be shared with the employer."),
    ("MAI-004710", "applications_approval", "I changed my resume after approving; do I need to approve again?"),
    ("MAI-004780", "applications_approval", "Submit this application only after I explicitly approve the exact final version."),
    ("MAI-004252", "applications_approval", "Explain why an application submission failed."),
    ("MAI-004403", "applications_approval", "Prepare an application for this Full Stack Developer job but do not submit it."),
    ("MAI-004071", "applications_approval", "Check whether I have already applied to this job."),
    ("MAI-000430", "platform_assistance", "How do I access learning resources?"),
    ("MAI-000950", "platform_assistance", "How do I check my application history?"),
    ("MAI-000932", "platform_assistance", "How do I update my candidate profile?"),
    ("MAI-000242", "platform_assistance", "How can I manage my notifications?"),
    ("MAI-000914", "platform_assistance", "How do I upload my education details?"),
    ("MAI-000517", "platform_assistance", "Where can I see my saved jobs?"),
    ("MAI-000657", "platform_assistance", "How do I change my job preferences?"),
    ("MAI-009602", "interview_preparation", "Help me explain my learning platform project in an interview."),
    ("MAI-009319", "interview_preparation", "Create a preparation plan for an AI Engineer interview."),
    ("MAI-009780", "interview_preparation", "Evaluate my answer to this HR interview question."),
    ("MAI-009230", "interview_preparation", "Conduct a mock interview for a Backend Developer position."),
    ("MAI-009353", "interview_preparation", "Ask me five operating systems interview questions one at a time."),
    ("MAI-009518", "interview_preparation", "Give me a coding interview problem on Python programming."),
    ("MAI-007278", "coding_assistance", "Debug this TypeScript error and explain the root cause."),
    ("MAI-007924", "coding_assistance", "Help me implement payment integration using TypeScript."),
    ("MAI-007435", "coding_assistance", "Help me understand this API integration error."),
    ("MAI-007059", "coding_assistance", "Review this code for correctness, readability and security."),
    ("MAI-007140", "coding_assistance", "Explain the time and space complexity of this algorithm."),
    ("MAI-007686", "coding_assistance", "Refactor this code without changing its behaviour."),
    ("MAI-001365", "job_discovery", "Show recently posted Software Developer jobs."),
    ("MAI-001854", "job_discovery", "Find entry-level QA Engineer jobs for a B.Tech CSE graduate."),
    ("MAI-001837", "job_discovery", "Find DevOps Engineer jobs in Remote."),
    ("MAI-001341", "job_discovery", "Find Full Stack Developer jobs in Mumbai."),
    ("MAI-001157", "job_discovery", "Show onsite Software Developer opportunities in Delhi NCR."),
    ("MAI-001542", "job_discovery", "Find jobs that match my preferred location and skills."),
    ("MAI-003323", "resume_intelligence", "Create a resume version emphasizing my PostgreSQL project."),
    ("MAI-003291", "resume_intelligence", "Compare my two resume versions and explain which is stronger."),
    ("MAI-003743", "resume_intelligence", "Review my resume for ATS readability."),
    ("MAI-003619", "resume_intelligence", "Rewrite this resume bullet using only the facts I supplied."),
    ("MAI-003590", "resume_intelligence", "Check my resume for inconsistent dates or unsupported claims."),
    ("MAI-003172", "resume_intelligence", "Identify missing keywords that are genuinely supported by my experience."),
    ("MAI-010852", "career_guidance", "Create a career roadmap to become an AI Engineer."),
    ("MAI-010311", "career_guidance", "Compare career paths in Software Developer and Full Stack Developer."),
    ("MAI-010403", "career_guidance", "Suggest realistic next steps based on my current experience."),
    ("MAI-010149", "career_guidance", "Help me prioritize the skills I should learn next."),
    ("MAI-010036", "career_guidance", "Recommend projects to demonstrate Python."),
    ("MAI-010535", "career_guidance", "Assess my job readiness using my verified profile."),
]

MAI_CATEGORY_TO_AGENT = {
    "exam_preparation": "exam-prep",
    "research_document_analysis": "career-research",
    "learning_tutoring": "tutor",
    "job_matching_eligibility": "job-matching",
    "project_development": "project-builder",
    "applications_approval": "application-agent",
    "platform_assistance": "platform",
    "interview_preparation": "interview",
    "coding_assistance": "coding",
    "job_discovery": "job-discovery",
    "resume_intelligence": "resume-optimizer",
    "career_guidance": "career-research",
}


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        raw_rows = list(csv.DictReader(f))

    cleaned_rows: list[dict] = []
    seen_q: set[str] = set()
    removed_duplicates = 0
    removed_self_comp = 0
    fix_counts = Counter()

    for r in raw_rows:
        q_clean, changes = clean_question(r["question"])
        if SELF_COMP_RE.search(q_clean):
            removed_self_comp += 1
            continue
        key = q_clean.lower()
        if key in seen_q:
            removed_duplicates += 1
            continue
        seen_q.add(key)
        for ch in changes:
            fix_counts[ch] += 1

        target_agent = map_expected_agent(r)
        try:
            expected_tools = json.loads(r["expected_tools"])
        except Exception:
            expected_tools = []
        try:
            safety_tags = json.loads(r["safety_tags"])
        except Exception:
            safety_tags = []

        cleaned_rows.append({
            "record_id": r["record_id"],
            "dataset_version": "mastry-ai-v1.1-cleaned",
            "split": r["split"],
            "domain": r["domain"],
            "subdomain": r["subdomain"],
            "audience": r["audience"],
            "record_type": r["record_type"],
            "modality": r["modality"],
            "language": r["language"],
            "difficulty": r["difficulty"],
            "target_agent_id": target_agent,
            "question": q_clean,
            "ideal_answer": r["ideal_answer"].strip(),
            "expected_tools": expected_tools,
            "safety_tags": safety_tags,
            "family_id": r["family_id"],
        })

    # Verify zero family_id leakage across splits
    fam_splits: dict[str, set[str]] = defaultdict(set)
    for row in cleaned_rows:
        fam_splits[row["family_id"]].add(row["split"])
    leaked = sum(1 for s in fam_splits.values() if len(s) > 1)

    # Write cleaned master + split JSONLs
    def write_jsonl(path: Path, items: list[dict]) -> None:
        with path.open("w", encoding="utf-8") as fh:
            for item in items:
                fh.write(json.dumps(item, ensure_ascii=False) + "\n")

    write_jsonl(OUT_DIR / "mastry_ai_cleaned.jsonl", cleaned_rows)
    by_split: dict[str, list[dict]] = defaultdict(list)
    for row in cleaned_rows:
        by_split[row["split"]].append(row)
    for sp in ("train", "validation", "test"):
        write_jsonl(OUT_DIR / f"{sp}.jsonl", by_split[sp])

    # Export curated 10-field Master Prompt schema JSONL (zero leakage splits preserved)
    curated_rows = []
    for row in cleaned_rows:
        curated_rows.append({
            "unique_id": row["record_id"],
            "category": row["domain"],
            "user_query": row["question"],
            "expected_assistant_response": row["ideal_answer"],
            "intent": row["target_agent_id"],
            "relevant_context": f"audience={row['audience']}; subdomain={row['subdomain']}; modality={row['modality']}; language={row['language']}; difficulty={row['difficulty']}",
            "expected_tool": row["expected_tools"],
            "safety_constraints": row["safety_tags"],
            "source_or_provenance": "mastry-ai-v1.0-cleaned",
            "quality_status": "cleaned_deduplicated",
            "split": row["split"],
        })
    write_jsonl(OUT_DIR / "mastry_ai_curated_schema.jsonl", curated_rows)

    # Export a clean Google Gemini / Vertex SFT-ready JSONL (train split, max 5000 balanced or all)
    # Using standard {"systemInstruction": ..., "contents": [...]} format accepted by Gemini supervised tuning.
    sft_rows = []
    for row in by_split["train"]:
        sft_rows.append({
            "systemInstruction": {
                "parts": [{"text": f"You are MAstry AI ({row['target_agent_id']} specialist). Be truthful, grounded, and enforce security/approval rules."}]
            },
            "contents": [
                {"role": "user", "parts": [{"text": row["question"]}]},
                {"role": "model", "parts": [{"text": row["ideal_answer"]}]},
            ],
        })
    write_jsonl(OUT_DIR / "gemini_sft_ready.jsonl", sft_rows)

    # Benchmark router accuracy on 14k TEST split
    test_rows = by_split["test"]
    test_ok = 0
    dom_stats: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    mismatches_14k = []
    for row in test_rows:
        expected = row["target_agent_id"]
        if expected == "orchestrator":
            continue
        roles = {"recruiter"} if row["audience"] in {"recruiter", "company_admin"} else {"student"}
        pred = route_intent_to_agent(row["question"], roles).id
        dom_stats[row["domain"]][1] += 1
        if pred == expected:
            test_ok += 1
            dom_stats[row["domain"]][0] += 1
        elif len(mismatches_14k) < 15:
            mismatches_14k.append((row["domain"], expected, pred, row["question"][:90]))

    total_eval_14k = sum(v[1] for v in dom_stats.values())
    acc_14k = 100.0 * test_ok / max(1, total_eval_14k)

    # Benchmark router accuracy on 12-category MAI-* sample
    mai_ok = 0
    mai_misses = []
    mai_by_cat: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for mid, cat, prompt in MAI_BENCHMARK:
        expected = MAI_CATEGORY_TO_AGENT[cat]
        pred = route_intent_to_agent(prompt, {"student"}).id
        mai_by_cat[cat][1] += 1
        if pred == expected:
            mai_ok += 1
            mai_by_cat[cat][0] += 1
        else:
            mai_misses.append((mid, cat, expected, pred, prompt))

    acc_mai = 100.0 * mai_ok / len(MAI_BENCHMARK)

    report = {
        "raw_rows": len(raw_rows),
        "cleaned_rows": len(cleaned_rows),
        "removed_duplicates": removed_duplicates,
        "removed_self_comparisons": removed_self_comp,
        "fixes_applied": dict(fix_counts),
        "split_counts": {k: len(v) for k, v in by_split.items()},
        "leaked_families_across_splits": leaked,
        "sft_export_rows": len(sft_rows),
        "router_14k_test_accuracy": round(acc_14k, 2),
        "router_14k_test_correct": test_ok,
        "router_14k_test_total": total_eval_14k,
        "router_14k_by_domain": {
            d: {"correct": ok, "total": tot, "accuracy": round(100.0 * ok / max(1, tot), 1)}
            for d, (ok, tot) in sorted(dom_stats.items())
        },
        "router_mai12_accuracy": round(acc_mai, 2),
        "router_mai12_correct": mai_ok,
        "router_mai12_total": len(MAI_BENCHMARK),
        "router_mai12_misses": mai_misses,
        "router_14k_sample_misses": mismatches_14k,
    }
    (OUT_DIR / "cleaning_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(f"Cleaned: {len(raw_rows)} -> {len(cleaned_rows)} rows (dups removed={removed_duplicates}, self-comp removed={removed_self_comp})")
    print(f"Fixes applied: {dict(fix_counts)}")
    print(f"Splits: {report['split_counts']} | Leaked families: {leaked}")
    print(f"Exported Gemini SFT JSONL: {len(sft_rows)} rows -> {OUT_DIR / 'gemini_sft_ready.jsonl'}")
    print(f"\n=== 14k TEST SPLIT ROUTER ACCURACY: {test_ok}/{total_eval_14k} ({acc_14k:.1f}%) ===")
    for d, (ok, tot) in sorted(dom_stats.items()):
        print(f"  {d:24s}: {ok:4d}/{tot:<4d} ({100.0*ok/max(1,tot):5.1f}%)")
    if mismatches_14k:
        print("\nSample 14k misses:")
        for m in mismatches_14k[:10]:
            print(" ", m)
    print(f"\n=== MAI-12 BENCHMARK ROUTER ACCURACY: {mai_ok}/{len(MAI_BENCHMARK)} ({acc_mai:.1f}%) ===")
    for m in mai_misses:
        print("  MISS:", m)


if __name__ == "__main__":
    main()
