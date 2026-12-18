"""Allowlisted tools for the MAstry™ LangGraph Career Agent."""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any
from sqlalchemy.orm import Session
from ai.prompts.education_domain import (
    MASTRY_APPLICATION_ANSWERS_PROMPT,
    MASTRY_MOCK_INTERVIEW_GEN_PROMPT,
    detect_education_stream,
)
from app.integrations.llm import chat_json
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
    resume = resolve_default_resume(user.id, db)
    resume_excerpt = (resume.raw_text or "")[:3000] if resume else ""
    org = db.get(Organization, job.organization_id)
    company_name = org.name if org else "your organization"
    screening_qs = [str(q).strip() for q in (job.screening_questions or []) if str(q).strip()]
    answers: dict[str, str] = {
        "why_this_role": f"I am applying for {job.title} at {company_name} because my background in {', '.join(skills[:4]) or 'relevant coursework and projects'} aligns directly with the role's requirements.",
        "availability": f"Graduating in {student.graduation_year if student and student.graduation_year else 2027}; available for {job.work_mode} engagement.",
    }
    sq_block = "\n".join(f"- {q}" for q in screening_qs) if screening_qs else "(None)"
    ai_ans = chat_json(
        MASTRY_APPLICATION_ANSWERS_PROMPT,
        (
            f"Candidate: {user.full_name}, Degree: {student.degree if student else ''} {student.branch if student else ''}, "
            f"Grad Year: {student.graduation_year if student else 'N/A'}, CGPA: {student.cgpa if student else 'N/A'}, "
            f"Skills: {', '.join(skills)}\n"
            f"Default Resume Excerpt:\n{resume_excerpt}\n\n"
            f"Target Job: {job.title} at {company_name} ({job.work_mode})\nJD: {job.description[:1500]}\n"
            f"Company Screening Questions to Answer:\n{sq_block}"
        ),
    )
    if ai_ans:
        if isinstance(ai_ans.get("why_this_role"), str) and ai_ans["why_this_role"].strip():
            answers["why_this_role"] = ai_ans["why_this_role"].strip()
        if isinstance(ai_ans.get("availability"), str) and ai_ans["availability"].strip():
            answers["availability"] = ai_ans["availability"].strip()
        ai_sq = ai_ans.get("screening_answers")
        if isinstance(ai_sq, dict):
            for q in screening_qs:
                val = ai_sq.get(q)
                if isinstance(val, str) and val.strip():
                    answers[q] = val.strip()
    for q in screening_qs:
        if q not in answers:
            answers[q] = answers["why_this_role"]
    return answers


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
    from app.models.entities import OrganizationMember
    for member in db.query(OrganizationMember).filter_by(organization_id=job.organization_id, status="active").all():
        if member.user_id != user.id:
            db.add(Notification(
                user_id=member.user_id,
                title="New application received",
                body=f"{user.full_name} applied for {job.title}.",
                kind="application",
                action_url=f"/recruiter/jobs/{job.id}/applicants",
            ))
    approval.status = "submitted"
    approval.decided_at = now
    db.commit()
    db.refresh(app_row)
    from app.api.v1.applications import _notify_application_emails
    from app.services.realtime import realtime_hub
    _notify_application_emails(db, app_row, job, user)
    realtime_hub.emit(f"user:{user.id}", "application.created", {"id": app_row.id, "job_id": job.id, "job_title": job.title, "status": app_row.status})
    realtime_hub.emit(
        f"org:{job.organization_id}",
        "applicant.received",
        {"application_id": app_row.id, "job_id": job.id, "job_title": job.title, "candidate_name": user.full_name},
    )
    return app_row


def list_my_applications(user: Profile, db: Session) -> list[dict[str, Any]]:
    rows = db.query(Application).filter_by(user_id=user.id).order_by(Application.created_at.desc()).all()
    return [{"id": a.id, "job_id": a.job_id, "status": a.status, "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None} for a in rows]


def prepare_mock_interview(target_role: str, degree: str | None = None, branch: str | None = None) -> list[str]:
    stream = detect_education_stream(degree, branch, target_role)
    ai_qs = chat_json(
        MASTRY_MOCK_INTERVIEW_GEN_PROMPT,
        f"Target Role: {target_role}\nAcademic Stream: {stream}\nDegree/Branch: {degree or ''} {branch or ''}",
    )
    if ai_qs and isinstance(ai_qs.get("questions"), list):
        clean = [str(q).strip() for q in ai_qs["questions"] if str(q).strip()]
        if len(clean) >= 3:
            return clean[:5]

    if stream == "management_finance":
        return [
            f"For a {target_role} role, walk through how you analyze unit economics (CAC, LTV, or working capital) in a real business case.",
            "How would you prioritize competing stakeholder KPIs under tight quarterly budget constraints?",
            "Tell me about a project, case competition, or internship where data backed your business recommendation.",
            "How do you structure an executive summary when presenting insights to senior leadership?",
        ]
    if stream == "core_eng":
        return [
            f"Describe an engineering system or hardware/CAD simulation you designed for {target_role} and how you validated tolerances.",
            "How do you diagnose root causes when lab measurements diverge from theoretical simulations?",
            "Walk through safety, power, or thermal trade-offs in your capstone or industrial internship project.",
        ]
    if stream == "life_sciences":
        return [
            f"Explain how Good Clinical/Laboratory Practices (GCP/GLP) shape data integrity in a {target_role} workflow.",
            "Walk through an assay, bioinformatics analysis, or literature review project and how you handled experimental variance.",
            "How do you stay compliant with CDSCO/FDA documentation and pharmacovigilance reporting standards?",
        ]
    if stream == "design_humanities":
        return [
            f"Walk through a portfolio case study for {target_role}: user problem, research findings, iterations, and measurable impact.",
            "How do you ensure accessibility (WCAG contrast, keyboard navigation) and clarity across mobile/desktop screens?",
            "Tell me about constructive critique you received and how it reshaped your design or editorial work.",
        ]
    if "ai" in target_role.lower() or "ml" in target_role.lower():
        return [
            "Explain how you evaluate an LLM or RAG system for hallucinations and factual grounding.",
            "How do you handle imbalanced datasets, train/test contamination, and latency budgets?",
            "Describe an AI project you built from raw data ingestion to FastAPI deployment.",
        ]
    return [
        "Walk me through a technical project you built and the architectural trade-offs you made.",
        "How do you debug a slow database query or failing API endpoint in production?",
        "Tell me about a time you resolved a technical or teamwork challenge using structured evidence.",
    ]
