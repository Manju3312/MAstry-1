from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, get_optional_user, require_roles
from app.core.database import get_db
from app.models.entities import Job, JobApplicationQuestion, Opportunity, Organization, Profile, SavedJob, StudentProfile, UserSkill
from app.services.application_requirements import normalize_application_requirements, serialize_custom_question
from app.services.ats import calculate_job_match_score, resolve_default_resume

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
        }
        for o in rows
    ]


@router.get("/stats/public")
def public_stats(db: Session = Depends(get_db)):
    return {
        "verified_jobs": db.query(Job).filter_by(status="published", verification_status="verified").count(),
        "verified_employers": db.query(Organization).filter_by(kind="employer", verification_status="verified").count(),
        "opportunities": db.query(Opportunity).filter_by(published=True).count(),
        "students": db.query(Profile).filter_by(account_type="student").count(),
    }
