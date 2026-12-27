from __future__ import annotations

import re
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, get_optional_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.integrations.email import email_configured, send_transactional_email
from app.integrations.email_templates import application_confirmation_email, new_applicant_alert_email
from app.models.entities import (
    Job,
    JobApplicationQuestion,
    Notification,
    Opportunity,
    OpportunityApplication,
    Organization,
    Profile,
    Resume,
    SavedJob,
    StudentProfile,
    UserSkill,
)
from app.services.application_requirements import normalize_application_requirements, serialize_custom_question
from app.services.ats import calculate_job_match_score, resolve_default_resume
from app.services.realtime import realtime_hub

router = APIRouter(tags=["jobs"])


def serialize_job(job: Job, db: Session, viewer: Profile | None = None) -> dict:
    org = db.get(Organization, job.organization_id)
    match_preview = None
    if viewer and viewer.account_type == "student":
        student = db.get(StudentProfile, viewer.id)
        resume = resolve_default_resume(viewer.id, db)
        skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=viewer.id).all() if us.skill]
        match_preview = calculate_job_match_score(resume.raw_text if resume else "", job, student, skills)
    return {
        "id": job.id,
        "organization_id": job.organization_id,
        "company_name": org.name if org else "Company",
        "company_verified": bool(org and org.verification_status == "verified"),
        "title": job.title,
        "slug": job.slug,
        "description": job.description,
        "responsibilities": job.responsibilities,
        "education_criteria": job.education_criteria,
        "required_skills": [s.skill_name for s in job.skills if s.is_required],
        "preferred_skills": [s.skill_name for s in job.skills if not s.is_required],
        "employment_type": job.employment_type,
        "work_mode": job.work_mode,
        "city": job.city,
        "state": job.state,
        "country": job.country,
        "salary_min": float(job.salary_min) if job.salary_min is not None else None,
        "salary_max": float(job.salary_max) if job.salary_max is not None else None,
        "currency": job.currency,
        "experience_min_months": job.experience_min_months,
        "experience_max_months": job.experience_max_months,
        "graduation_years": job.graduation_years or [],
        "eligibility_rules": job.eligibility_rules or {},
        "application_requirements": normalize_application_requirements(job.application_requirements),
        "custom_questions": [
            serialize_custom_question(q)
            for q in db.query(JobApplicationQuestion)
            .filter_by(job_id=job.id)
            .order_by(JobApplicationQuestion.display_order.asc(), JobApplicationQuestion.created_at.asc())
            .all()
        ],
        "screening_questions": job.screening_questions or [],
        "application_channel": job.application_channel,
        "external_url": job.external_url,
        "deadline_at": job.deadline_at.isoformat() if job.deadline_at else None,
        "status": job.status,
        "verification_status": job.verification_status,
        "source_name": job.source.name if job.source else "MHAstry Native Employer",
        "freshness_checked_at": job.freshness_checked_at.isoformat() if job.freshness_checked_at else None,
        "created_at": job.created_at.isoformat(),
        "match_preview": match_preview,
    }


@router.get("/jobs")
def list_public_jobs(
    q: str = "",
    city: str = "",
    employment_type: str = "",
    work_mode: str = "",
    salary_min: float | None = None,
    verified_only: bool = True,
    limit: int = Query(default=24, le=100),
    offset: int = 0,
    viewer: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm import joinedload, selectinload
    query = (
        db.query(Job)
        .options(
            joinedload(Job.organization),
            joinedload(Job.source),
            selectinload(Job.skills),
            selectinload(Job.custom_questions),
        )
        .filter(Job.status == "published")
    )
    if verified_only:
        query = query.filter(Job.verification_status == "verified")
    if employment_type.strip():
        query = query.filter(Job.employment_type == employment_type.strip())
    if work_mode.strip():
        query = query.filter(Job.work_mode == work_mode.strip())

    rows = query.order_by(Job.created_at.desc()).all()
    if q.strip():
        ql = q.strip().lower()
        rows = [
            j for j in rows
            if ql in j.title.lower()
            or ql in j.description.lower()
            or ql in (j.organization.name.lower() if j.organization else "")
            or any(ql in s.skill_name.lower() for s in j.skills)
        ]
    if city.strip():
        cl = city.strip().lower()
        rows = [j for j in rows if cl in (j.city or "").lower() or cl in (j.state or "").lower() or cl in j.work_mode.lower()]
    if salary_min is not None:
        rows = [j for j in rows if (j.salary_max or j.salary_min or 0) >= salary_min]

    total = len(rows)
    page = rows[offset : offset + limit]
    return {"items": [serialize_job(j, db, viewer) for j in page], "total": total}


@router.get("/jobs/{slug_or_id}")
def get_job_detail(slug_or_id: str, viewer: Profile | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    job = None
    try:
        uuid.UUID(slug_or_id)
        job = db.query(Job).filter(Job.id == slug_or_id).first()
    except (ValueError, AttributeError):
        pass
    if not job:
        job = db.query(Job).filter(Job.slug == slug_or_id).first()
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Job not found.")
    return serialize_job(job, db, viewer)


@router.get("/saved-jobs")
def get_saved_jobs(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(SavedJob).filter_by(user_id=user.id).all()
    out = []
    for row in rows:
        job = db.get(Job, row.job_id)
        if job and job.status == "published" and job.verification_status == "verified":
            out.append(serialize_job(job, db, user))
    return out


@router.post("/saved-jobs/{job_id}")
def toggle_saved_job(job_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified published job not found.")
    existing = db.query(SavedJob).filter_by(user_id=user.id, job_id=job_id).first()
    if existing:
        db.delete(existing)
        saved = False
    else:
        db.add(SavedJob(user_id=user.id, job_id=job_id))
        saved = True
    db.commit()
    return {"saved": saved, "job_id": job_id}


@router.get("/opportunities")
def list_opportunities(category: str = "", db: Session = Depends(get_db)):
    q = db.query(Opportunity).filter_by(published=True)
    if category:
        q = q.filter_by(category=category)
    rows = q.order_by(Opportunity.created_at.desc()).all()
    return [
        {
            "id": o.id,
            "title": o.title,
            "slug": o.slug,
            "category": o.category,
            "organizer": o.organizer,
            "mode": o.mode,
            "location": o.location,
            "deadline_at": o.deadline_at.isoformat() if o.deadline_at else None,
            "description": o.description,
            "apply_url": o.apply_url,
            "organization_id": o.organization_id,
        }
        for o in rows
    ]


@router.get("/opportunities/me/applications")
def list_my_opportunity_applications(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(OpportunityApplication)
        .filter_by(user_id=user.id)
        .order_by(OpportunityApplication.created_at.desc())
        .all()
    )
    out = []
    for a in rows:
        opp = db.get(Opportunity, a.opportunity_id)
        out.append({
            "id": a.id,
            "opportunity_id": a.opportunity_id,
            "title": opp.title if opp else "Program",
            "category": opp.category if opp else "",
            "organizer": opp.organizer if opp else "",
            "mode": opp.mode if opp else "",
            "status": a.status,
            "recruiter_note": a.recruiter_note,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        })
    return out


@router.post("/opportunities/{opportunity_id}/apply", status_code=201)
def apply_to_opportunity(
    opportunity_id: str,
    payload: dict,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    opp = db.get(Opportunity, opportunity_id)
    if not opp or not opp.published:
        raise HTTPException(404, "Opportunity not found or no longer accepting applications.")

    existing = (
        db.query(OpportunityApplication)
        .filter_by(opportunity_id=opp.id, user_id=user.id)
        .first()
    )
    if existing:
        raise HTTPException(409, "You have already applied to this opportunity.")

    sp = db.get(StudentProfile, user.id)
    full_name = str(payload.get("full_name") or user.full_name or "").strip()
    email = str(payload.get("email") or user.email or "").strip()
    phone = str(payload.get("phone") or user.phone or "").strip() or None
    college_or_company = str(payload.get("college_or_company") or (sp.college_name if sp else "") or "").strip() or None
    portfolio_url = str(payload.get("portfolio_url") or "").strip() or None
    motivation = str(payload.get("motivation") or "").strip() or None
    resume_id = str(payload.get("resume_id") or "").strip() or None

    if len(full_name) < 2:
        raise HTTPException(422, "Full name is required.")
    if not email or "@" not in email:
        raise HTTPException(422, "A valid email address is required.")
    if portfolio_url and not re.match(r"^https?://", portfolio_url, re.IGNORECASE):
        raise HTTPException(422, "Portfolio / Demo URL must start with http:// or https://.")
    if resume_id:
        res = db.get(Resume, resume_id)
        if not res or res.user_id != user.id:
            resume_id = None

    app_row = OpportunityApplication(
        opportunity_id=opp.id,
        organization_id=opp.organization_id,
        user_id=user.id,
        resume_id=resume_id,
        full_name=full_name,
        email=email,
        phone=phone,
        college_or_company=college_or_company,
        portfolio_url=portfolio_url,
        motivation=motivation,
        status="submitted",
    )
    db.add(app_row)
    db.flush()

    # In-app confirmation notification to Candidate
    db.add(
        Notification(
            user_id=user.id,
            title=f"Applied to {opp.title}",
            body=f"Your {opp.category} application has been delivered to {opp.organizer}.",
            kind="application",
            action_url="/dashboard/applications",
        )
    )
    # In-app notification STRICTLY to the recruiter who uploaded this opportunity
    uploader = db.get(Profile, opp.created_by) if opp.created_by else None
    if uploader:
        db.add(
            Notification(
                user_id=uploader.id,
                title=f"New {opp.category.title()} Application",
                body=f"{full_name} applied to {opp.title}.",
                kind="application",
                action_url="/recruiter/opportunities",
            )
        )
    db.commit()
    db.refresh(app_row)

    # Transactional email strictly to the candidate & the exact uploader recruiter
    if email_configured():
        if email:
            subj, html, text = application_confirmation_email(
                full_name,
                opp.title,
                opp.organizer,
                settings.primary_web_origin,
                location=opp.location or "",
                work_mode=opp.mode or "",
                application_id=app_row.id,
            )
            send_transactional_email(
                email,
                subj,
                html,
                text,
                db=db,
                user_id=user.id,
                category="application_update",
                idempotency_key=f"opp-app-cand-{app_row.id}",
                background=True,
            )
        if uploader and uploader.email:
            r_subj, r_html, r_text = new_applicant_alert_email(
                opp.organizer or uploader.full_name,
                full_name,
                email,
                opp.title,
                f"{settings.primary_web_origin}/recruiter/opportunities",
            )
            send_transactional_email(
                uploader.email,
                r_subj,
                r_html,
                r_text,
                db=db,
                user_id=uploader.id,
                category="candidate_application",
                idempotency_key=f"opp-app-rec-{app_row.id}",
                background=True,
            )

    if opp.organization_id:
        realtime_hub.emit(
            f"org:{opp.organization_id}",
            "opportunity.applicant_received",
            {"opportunity_id": opp.id, "opportunity_title": opp.title, "candidate_name": full_name},
        )
    realtime_hub.emit(
        f"user:{user.id}",
        "opportunity.applied",
        {"id": app_row.id, "opportunity_id": opp.id, "status": "submitted"},
    )
    return {
        "id": app_row.id,
        "opportunity_id": app_row.opportunity_id,
        "status": app_row.status,
        "created_at": app_row.created_at.isoformat() if app_row.created_at else None,
    }


@router.post("/opportunities/applications/{app_id}/withdraw")
def withdraw_opportunity_application(
    app_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    oa = db.get(OpportunityApplication, app_id)
    if not oa or oa.user_id != user.id:
        raise HTTPException(404, "Program application not found.")
    if oa.status in {"withdrawn", "rejected", "selected"}:
        raise HTTPException(409, f"Cannot withdraw a program application that is already {oa.status}.")
    oa.status = "withdrawn"
    db.commit()
    realtime_hub.emit(
        f"user:{user.id}",
        "opportunity.application_updated",
        {"id": oa.id, "opportunity_id": oa.opportunity_id, "status": "withdrawn"},
    )
    if oa.organization_id:
        realtime_hub.emit(
            f"org:{oa.organization_id}",
            "opportunity.applicant_received",
            {"opportunity_id": oa.opportunity_id, "status": "withdrawn"},
        )
    return {"id": oa.id, "opportunity_id": oa.opportunity_id, "status": oa.status}


@router.get("/stats/public")
def public_stats(db: Session = Depends(get_db)):
    return {
        "verified_jobs": db.query(Job).filter_by(status="published", verification_status="verified").count(),
        "verified_employers": db.query(Organization).filter_by(kind="employer", verification_status="verified").count(),
        "opportunities": db.query(Opportunity).filter_by(published=True).count(),
        "students": db.query(Profile).filter_by(account_type="student").count(),
    }
