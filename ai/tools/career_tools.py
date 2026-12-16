"""Allowlisted tools for the MAstry™ LangGraph Career Agent."""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any
from sqlalchemy.orm import Session
from app.models.entities import (
    AgentApproval,
    AgentToolExecution,
    Application,
    ApplicationAnswer,
    ApplicationConsent,
    ApplicationEvent,
    Job,
    JobMatch,
    Notification,
    Organization,
    Profile,
    Resume,
    ResumeVersion,
    StudentProfile,
    UserSkill,
)
from app.services.ats import (
    build_tailored_resume_version,
    calculate_job_match_score,
    resolve_default_resume,
)

ALLOWLISTED_TOOLS = {
    "check_candidate_readiness",
    "parse_default_resume",
    "search_verified_jobs",
    "check_job_eligibility",
    "calculate_job_match",
    "tailor_resume_for_job",
    "compare_resume_versions",
    "generate_application_answers",
    "prepare_application",
    "request_user_approval",
    "apply_to_verified_job",
    "list_my_applications",
    "prepare_mock_interview",
}


def record_tool_exec(db: Session, run_id: str, tool_name: str, input_data: dict, output_data: dict, started: float, ok: bool = True) -> None:
    if tool_name not in ALLOWLISTED_TOOLS:
        raise PermissionError(f"Tool '{tool_name}' is not in the MAstry agent allowlist.")
    db.add(AgentToolExecution(
        run_id=run_id,
        tool_name=tool_name,
        input_json=input_data,
        output_json=output_data,
        success=ok,
        duration_ms=int((time.perf_counter() - started) * 1000),
    ))
    db.flush()


def check_candidate_readiness(user: Profile, db: Session) -> dict[str, Any]:
    student = db.get(StudentProfile, user.id)
    resume = resolve_default_resume(user.id, db)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    missing: list[str] = []
    if not user.email_verified:
        missing.append("Verify email address")
    if not student or not student.degree:
        missing.append("Complete education details")
    if not skills:
        missing.append("Add skills to career profile")
    if not resume:
        missing.append("Upload default resume")
    return {
        "ready": len(missing) == 0,
        "email_verified": user.email_verified,
        "has_default_resume": resume is not None,
        "default_resume_name": resume.file_name if resume else None,
        "skill_count": len(skills),
        "missing": missing,
    }


def parse_default_resume(user: Profile, db: Session, resume_id: str | None = None) -> dict[str, Any]:
    resume = resolve_default_resume(user.id, db, resume_id=resume_id)
    if not resume:
        return {"found": False, "text_preview": "", "resume_id": None}
    return {
        "found": True,
        "resume_id": resume.id,
        "file_name": resume.file_name,
        "text_length": len(resume.raw_text or ""),
        "text_preview": (resume.raw_text or "")[:500],
    }


def search_verified_jobs(
    db: Session,
    query: str = "",
    city: str = "",
    employment_type: str = "",
    work_mode: str = "",
    limit: int = 10,
) -> list[Job]:
    rows = db.query(Job).filter_by(status="published", verification_status="verified").all()
    results: list[Job] = []
    q_low = query.lower().strip()
    c_low = city.lower().strip()
    for j in rows:
        if employment_type and j.employment_type != employment_type:
            continue
        if work_mode and j.work_mode != work_mode:
            continue
        if c_low and c_low not in (j.city or "").lower() and c_low not in (j.work_mode or "").lower():
            continue
        if q_low:
            haystack = f"{j.title} {j.description} {' '.join(s.skill_name for s in j.skills)}".lower()
            if not any(tok in haystack for tok in q_low.split()):
                continue
        results.append(j)
    return results[:limit]


def check_job_eligibility(user: Profile, job: Job, db: Session) -> dict[str, Any]:
    student = db.get(StudentProfile, user.id)
    match = calculate_job_match_score("", job, student, [])
    return {"eligible": match["eligibility_passed"], "reasons": match["eligibility_reasons"]}


def calculate_job_match(user: Profile, job: Job, db: Session, resume_text: str = "") -> dict[str, Any]:
    student = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    match = calculate_job_match_score(resume_text, job, student, skills)
    existing = db.query(JobMatch).filter_by(user_id=user.id, job_id=job.id).first()
    if existing:
        existing.match_score = match["score"]
        existing.eligibility_passed = match["eligibility_passed"]
        existing.eligibility_reasons = match["eligibility_reasons"]
        existing.matched_skills = match["matched_keywords"]
        existing.missing_skills = match["missing_keywords"]
    else:
        db.add(JobMatch(
            user_id=user.id,
            job_id=job.id,
            match_score=match["score"],
            eligibility_passed=match["eligibility_passed"],
            eligibility_reasons=match["eligibility_reasons"],
            matched_skills=match["matched_keywords"],
            missing_skills=match["missing_keywords"],
        ))
    db.flush()
    return match


def tailor_resume_for_job(user: Profile, job: Job, db: Session, resume_id: str | None = None) -> ResumeVersion:
    return build_tailored_resume_version(user, job, db, resume_id=resume_id)


def compare_resume_versions(default_resume: Resume | None, version: ResumeVersion) -> dict[str, Any]:
    return {
        "base_resume": default_resume.file_name if default_resume else "Profile Baseline",
        "version_id": version.id,
        "ats_score": version.ats_score,
        "diff_notes": version.diff_notes,
    }


def generate_application_answers(user: Profile, job: Job, db: Session) -> dict[str, str]:
    student = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    org = db.get(Organization, job.organization_id)
    return {
        "why_this_role": f"I am applying for {job.title} at {org.name if org else 'your company'} because my background in {', '.join(skills[:4]) or 'software engineering'} aligns directly with the role's requirements.",
        "availability": f"Graduating in {student.graduation_year if student and student.graduation_year else 2027}; available for {job.work_mode} engagement.",
    }


def prepare_application(
    run_id: str,
    user: Profile,
    job: Job,
    version: ResumeVersion,
    answers: dict[str, str],
    db: Session,
) -> AgentApproval:
    approval = AgentApproval(
        run_id=run_id,
        user_id=user.id,
        job_id=job.id,
        resume_version_id=version.id,
        prepared_answers=answers,
        status="pending",
    )
    db.add(approval)
    db.flush()
    return approval


def request_user_approval(approval: AgentApproval) -> dict[str, Any]:
    return {"approval_id": approval.id, "status": approval.status, "requires_human_confirmation": True}


def apply_to_verified_job(
    user: Profile,
    approval: AgentApproval,
    db: Session,
    idempotency_key: str | None = None,
) -> Application:
    if approval.status not in {"approved", "pending"}:
        raise ValueError("Approval record cannot be submitted.")
    if not user.email_verified:
        raise PermissionError("Verify your email before submitting applications.")
    existing = db.query(Application).filter_by(user_id=user.id, job_id=approval.job_id).first()
    if existing:
        return existing

    job = db.get(Job, approval.job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise ValueError("Target job is not published and verified.")

    if approval.resume_version_id:
        rv = db.get(ResumeVersion, approval.resume_version_id)
        if rv and rv.user_id == user.id:
            rv.approved_by_student = True
            rv.status = "approved"
            rv.approved_at = datetime.now(timezone.utc)

    now = datetime.now(timezone.utc)
    app_row = Application(
        user_id=user.id,
        job_id=job.id,
        organization_id=job.organization_id,
        resume_version_id=approval.resume_version_id,
        source="ai_career_agent",
        submission_channel=job.application_channel,
        idempotency_key=idempotency_key or str(uuid.uuid4()),
        status="submitted",
        submitted_at=now,
    )
    db.add(app_row)
    db.flush()

    for q, a in (approval.prepared_answers or {}).items():
        db.add(ApplicationAnswer(application_id=app_row.id, question_text=q, answer_text=str(a), ai_assisted=True))
    db.add(ApplicationConsent(
        application_id=app_row.id,
        user_id=user.id,
        consented=True,
        consent_text="Student explicitly reviewed and approved AI Career Agent application submission.",
    ))
    db.add(ApplicationEvent(
        application_id=app_row.id,
        event_type="application_submitted",
        new_status="submitted",
        actor_user_id=user.id,
        source="ai_career_agent",
        note="Submitted after explicit student approval.",
    ))
    db.add(Notification(
        user_id=user.id,
        title="Application submitted",
        body=f"Your approved AI Career Agent application for {job.title} was submitted.",
        kind="application",
        action_url=f"/dashboard/applications/{app_row.id}",
    ))
    approval.status = "submitted"
    approval.decided_at = now
    db.commit()
    db.refresh(app_row)
    return app_row


def list_my_applications(user: Profile, db: Session) -> list[dict[str, Any]]:
    rows = db.query(Application).filter_by(user_id=user.id).order_by(Application.created_at.desc()).all()
    return [{"id": a.id, "job_id": a.job_id, "status": a.status, "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None} for a in rows]


def prepare_mock_interview(target_role: str) -> list[str]:
    role = target_role.lower()
    if "ai" in role or "ml" in role:
        return [
            "Explain how you evaluate an LLM or RAG system for hallucinations.",
            "How do you handle imbalanced datasets and feature leakage?",
            "Describe an AI project you built from raw data to API deployment.",
        ]
    return [
        "Walk me through a technical project you built and the trade-offs you made.",
        "How do you debug a slow database query or failing API endpoint?",
        "Tell me about a time you resolved a challenge with a teammate.",
    ]
