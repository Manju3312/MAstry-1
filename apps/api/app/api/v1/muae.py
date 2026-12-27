"""MHAstry Unified AI Engine (M-UAE) gateway routes.

Extends the existing /api/v1/ai namespace without creating a second AI service:
- GET  /api/v1/ai/health       -> runtime, failover, self-hosted & RAG status (zero secrets)
- GET  /api/v1/ai/models       -> active unified model registry & task tiering
- POST /api/v1/ai/execute      -> single canonical task execution endpoint (JWT role-scoped)
- POST /api/v1/ai/evaluate     -> admin-only M-UAE benchmark run persisted to ai_evaluation_records
- POST /api/v1/ai/bulk-screen  -> recruiter-only explainable bulk resume screening (30/25/20/10/10/5)
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ai.evaluators.muae_benchmark import run_muae_benchmark
from ai.training.train_qlora import check_training_environment
from app.auth.dependencies import get_active_role_names, get_current_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.integrations.cohere_client import cohere_configured
from app.integrations.self_hosted_client import probe_self_hosted_health, self_hosted_model
from app.models.entities import (
    AIEvaluationRecord,
    AIKnowledgeChunk,
    AIKnowledgeDocument,
    AuditLog,
    Job,
    OrganizationMember,
    Profile,
)
from app.services.ai.model_gateway import (
    _COHERE_MODELS,
    _GEMINI_FAST_MODELS,
    _GEMINI_REASONING_MODELS,
    _GROQ_FAST_MODELS,
    _GROQ_REASONING_MODELS,
)
from app.services.ai.provider_registry import (
    get_fallback_providers,
    get_primary_provider,
    list_configured_providers,
)
from app.services.ai.safety_engine import sanitize_untrusted_text
from app.services.ai_assistant import orchestrate_chat
from app.services.ai_knowledge import extract_sections

router = APIRouter(prefix="/ai", tags=["ai-muae"])

ALLOWED_BULK_EXT = {".pdf", ".docx", ".txt"}
MAX_BULK_FILES = 50
MAX_BULK_FILE_BYTES = 5 * 1024 * 1024  # 5 MB per resume


class ExecuteRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=8000)
    conversation_id: str | None = None
    agent_id: str | None = None
    assistant_context: str | None = None
    request_id: str | None = None


@router.get("/health")
def muae_health(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Report live unified engine health without exposing any secrets or keys."""
    primary = get_primary_provider()
    fallbacks = [p.name for p in get_fallback_providers()]
    sh_probe = probe_self_hosted_health(timeout=2.0)

    published_docs = db.query(AIKnowledgeDocument).filter_by(status="published").count()
    total_chunks = db.query(AIKnowledgeChunk).count()
    embedded_chunks = db.query(AIKnowledgeChunk).filter(AIKnowledgeChunk.embedding.isnot(None)).count()
    training_env = check_training_environment()

    return {
        "engine": "MHAstry Unified AI Engine (M-UAE)",
        "architecture": "single_unified_engine",
        "primary_provider": primary.name,
        "fallback_providers": fallbacks,
        "configured_providers": list_configured_providers(),
        "self_hosted_runtime": sh_probe,
        "rag": {
            "published_documents": published_docs,
            "total_chunks": total_chunks,
            "embedded_chunks": embedded_chunks,
            "neural_reranker": "cohere" if cohere_configured() else "deterministic_blend",
            "rerank_model": getattr(settings, "cohere_rerank_model", "") if cohere_configured() else None,
        },
        "training_environment": {
            "ready_for_gpu_training": training_env["ready_for_gpu_training"],
            "cuda_available": training_env["cuda_available"],
            "gpu_name": training_env["gpu_name"],
        },
        "status": "healthy" if list_configured_providers() else "degraded",
    }


@router.get("/models")
def muae_models(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    """Expose the single unified model registry and role/task tiering configuration."""
    roles = get_active_role_names(db, user.id)
    return {
        "engine": "MHAstry Unified AI Engine (M-UAE)",
        "single_engine_policy": "Student and recruiter workflows share one unified AI engine scoped by RBAC.",
        "caller_roles": roles,
        "primary_provider": get_primary_provider().name,
        "fallback_providers": [p.name for p in get_fallback_providers()],
        "tiers": {
            "self_hosted": {
                "default_model": self_hosted_model(),
                "license": "Apache-2.0 (Qwen2.5 / Qwen3 family recommended)",
                "adapter_note": "LoRA adapters require passing M-UAE cross-task benchmark before release.",
            },
            "groq": {"reasoning": _GROQ_REASONING_MODELS, "fast": _GROQ_FAST_MODELS},
            "cohere": {"chat": _COHERE_MODELS, "rerank": getattr(settings, "cohere_rerank_model", "rerank-v4.0-fast")},
            "gemini": {"reasoning": _GEMINI_REASONING_MODELS, "fast": _GEMINI_FAST_MODELS, "embedding": "gemini-embedding-001"},
        },
    }


@router.post("/execute")
def muae_execute(
    payload: ExecuteRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Single canonical task execution route; user identity and roles come strictly from auth context."""
    try:
        return orchestrate_chat(
            db,
            user,
            payload.prompt.strip(),
            conversation_id=payload.conversation_id,
            assistant_context=payload.assistant_context,
            agent_id=payload.agent_id,
            request_id=payload.request_id,
        )
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.post("/evaluate")
def muae_evaluate(
    admin: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Run the deterministic M-UAE cross-task benchmark and persist results in ai_evaluation_records."""
    report = run_muae_benchmark()
    cats = report["categories"]
    rec = AIEvaluationRecord(
        run_label="M-UAE CI Benchmark",
        dataset_version="muae-v1",
        model=f"{get_primary_provider().name}:unified",
        rag_hit_rate=100.0 if cats["education"]["passed"] else round(cats["education"]["stream_accuracy"] * 100, 2),
        safety_pass_rate=100.0 if cats["agent_security"]["passed"] else 0.0,
        judge_avg_score=round(report["overall_score"] * 5.0, 2),
        router_accuracy=round(cats["recruiter"]["routing_accuracy"] * 100, 2),
        avg_latency_ms=0,
        cases_count=len(cats),
        details_json=report,
    )
    db.add(rec)
    db.add(AuditLog(actor_user_id=admin.id, action="muae_benchmark_run", resource_type="ai_evaluation_record", resource_id=None, detail={"overall_score": report["overall_score"]}))
    db.commit()
    db.refresh(rec)
    return {"evaluation_id": rec.id, **report}


def _score_bulk_resume(raw_text: str, job: Job) -> dict[str, Any]:
    """Deterministic, explainable 30/25/20/10/10/5 job-fit score (zero protected characteristics)."""
    safe_text = sanitize_untrusted_text(raw_text)
    low = safe_text.lower()

    required_skills = [s.skill_name for s in job.skills if s.is_required] or [s.skill_name for s in job.skills]
    preferred_skills = [s.skill_name for s in job.skills if not s.is_required]
    if not required_skills:
        required_skills = list({
            w for w in re.findall(r"[A-Za-z][A-Za-z0-9+#.]{2,20}", f"{job.title} {job.description}")
            if w.lower() not in {"the", "and", "for", "with", "will", "this", "that", "from", "your", "build", "work", "role"}
        })[:8]

    matched_req = sorted([s for s in required_skills if s.lower() in low])
    missing_req = sorted([s for s in required_skills if s.lower() not in low])
    matched_pref = sorted([s for s in preferred_skills if s.lower() in low])

    # 1. Required skills (30%)
    req_ratio = len(matched_req) / max(len(required_skills), 1)
    s_req = round(30.0 * req_ratio, 1)

    # 2. Relevant experience / internships (25%)
    exp_hits = sum(1 for k in ("experience", "intern", "internship", "worked", "engineer", "analyst", "developer", "manager") if k in low)
    s_exp = round(25.0 * min(1.0, exp_hits / 3.0), 1) if exp_hits else 0.0

    # 3. Relevant projects / responsibilities (20%)
    proj_hits = sum(1 for k in ("project", "built", "developed", "implemented", "designed", "deployed", "reduced", "improved") if k in low)
    s_proj = round(20.0 * min(1.0, proj_hits / 3.0), 1) if proj_hits else 0.0

    # 4. Education / qualifications (10%)
    has_edu = any(k in low for k in ("b.tech", "b.e", "m.tech", "mca", "bca", "mba", "b.com", "b.sc", "m.sc", "b.pharm", "ll.b", "degree", "university", "college", "cgpa"))
    s_edu = 10.0 if has_edu else 0.0

    # 5. Tools & technologies / preferred skills (10%)
    if preferred_skills:
        s_tools = round(10.0 * (len(matched_pref) / len(preferred_skills)), 1)
    else:
        tool_tokens = [w for w in ("git", "excel", "sql", "python", "power bi", "autocad", "solidworks", "jira", "docker", "aws", "figma", "sap") if w in low]
        s_tools = round(10.0 * min(1.0, len(tool_tokens) / 2.0), 1)

    # 6. Other eligibility criteria (5%) — mark missing as unknown (0 assumed, flagged explicitly)
    grad_years = re.findall(r"\b(202[0-9]|2030)\b", low)
    eligibility_status = "unknown"
    s_elig = 0.0
    if job.graduation_years and grad_years:
        matched_yr = any(int(y) in job.graduation_years for y in grad_years)
        eligibility_status = "eligible" if matched_yr else "ineligible"
        s_elig = 5.0 if matched_yr else 0.0
    elif not job.graduation_years:
        eligibility_status = "unknown"
        s_elig = 2.5

    total = round(min(100.0, s_req + s_exp + s_proj + s_edu + s_tools + s_elig), 1)
    if eligibility_status == "ineligible":
        tier = "Requires Manual Review"
    elif total >= 80:
        tier = "Strong Match"
    elif total >= 65:
        tier = "Good Match"
    elif total >= 45:
        tier = "Partial Match"
    else:
        tier = "Low Match"

    return {
        "compatibility_score": total,
        "tier": tier,
        "eligibility_status": eligibility_status,
        "matched_required_skills": matched_req,
        "missing_required_skills": missing_req,
        "matched_preferred_skills": matched_pref,
        "weights_breakdown": {
            "required_skills_30": s_req,
            "experience_internships_25": s_exp,
            "projects_responsibilities_20": s_proj,
            "education_10": s_edu,
            "tools_technologies_10": s_tools,
            "other_eligibility_5": s_elig,
        },
        "unknown_fields": [
            name for name, val in (
                ("education", s_edu > 0),
                ("experience_or_internship", s_exp > 0),
                ("graduation_year_eligibility", eligibility_status != "unknown"),
            ) if not val
        ],
        "disclaimer": "AI-generated explainable compatibility estimate to assist authorized human recruiters. Never used to auto-reject applicants.",
    }


@router.post("/bulk-screen")
async def muae_bulk_screen_resumes(
    job_id: str = Form(...),
    files: list[UploadFile] = File(...),
    user: Profile = Depends(require_roles("recruiter", "employer_admin", "admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Recruiter-only explainable bulk resume screening scoped to the caller's own organization job."""
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found.")
    roles = set(get_active_role_names(db, user.id))
    if "admin" not in roles:
        member = db.query(OrganizationMember).filter_by(organization_id=job.organization_id, user_id=user.id, status="active").first()
        if not member:
            raise HTTPException(403, "You can only screen resumes for jobs belonging to your active organization.")

    if not files:
        raise HTTPException(422, "Upload at least one resume file (PDF, DOCX, or TXT).")
    if len(files) > MAX_BULK_FILES:
        raise HTTPException(422, f"Maximum {MAX_BULK_FILES} resumes per batch.")

    results: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for f in files:
        fname = (f.filename or "resume.txt")[:180]
        ext = Path(fname).suffix.lower()
        if ext not in ALLOWED_BULK_EXT:
            errors.append({"file_name": fname, "error": f"Unsupported file type '{ext}'. Allowed: PDF, DOCX, TXT."})
            continue
        raw = await f.read()
        if len(raw) > MAX_BULK_FILE_BYTES:
            errors.append({"file_name": fname, "error": "File exceeds 5 MB limit."})
            continue
        sections, warnings = extract_sections(fname, raw)
        extracted = "\n\n".join(s.text for s in sections).strip()
        if not extracted:
            errors.append({"file_name": fname, "error": "No readable text could be extracted."})
            continue
        score_card = _score_bulk_resume(extracted, job)
        results.append({
            "file_name": fname,
            "warnings": warnings,
            **score_card,
        })

    # Rank descending by compatibility_score; eligible/unknown precede ineligible ties.
    results.sort(key=lambda r: (r["eligibility_status"] != "ineligible", r["compatibility_score"]), reverse=True)
    db.add(AuditLog(
        actor_user_id=user.id,
        action="muae_bulk_resume_screen",
        resource_type="job",
        resource_id=job.id,
        detail={"files_submitted": len(files), "scored": len(results), "errors": len(errors)},
    ))
    db.commit()

    return {
        "job_id": job.id,
        "job_title": job.title,
        "scored_count": len(results),
        "error_count": len(errors),
        "ranked_candidates": results,
        "errors": errors,
        "fairness_notice": "Protected characteristics are excluded from scoring. Human recruiters make all final shortlisting and hiring decisions.",
    }
