from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session
from ai.prompts.education_domain import (
    EDUCATION_STREAMS,
    MASTRY_GROWTH_ROADMAP_PROMPT,
    detect_education_stream,
)
from app.auth.dependencies import get_current_user, require_roles, serialize_profile_verification_summary
from app.core.database import get_db
from app.integrations.llm import chat_json
from app.models.entities import (
    AIMemoryItem,
    Application,
    Certification,
    Education,
    Experience,
    Profile,
    Project,
    Resume,
    Skill,
    StudentProfile,
    UserConsent,
    UserSkill,
)
from app.schemas.payloads import StudentProfileUpdate

router = APIRouter(prefix="/profiles", tags=["profiles"])


def _serialize_student_profile(user: Profile, db: Session) -> dict:
    sp = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    edus = db.query(Education).filter_by(user_id=user.id).all()
    exps = db.query(Experience).filter_by(user_id=user.id).all()
    projs = db.query(Project).filter_by(user_id=user.id).all()
    certs = db.query(Certification).filter_by(user_id=user.id).all()
    resumes = db.query(Resume).filter_by(user_id=user.id).order_by(Resume.is_default.desc()).all()

    completed = 0
    total = 5
    if user.email_verified:
        completed += 1
    if sp and sp.degree:
        completed += 1
    if skills:
        completed += 1
    if sp and sp.preferred_roles:
        completed += 1
    if resumes:
        completed += 1

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "email_verified": user.email_verified,
        "college_name": sp.college_name if sp else None,
        "headline": sp.headline if sp else None,
        "bio": sp.bio if sp else None,
        "degree": sp.degree if sp else None,
        "branch": sp.branch if sp else None,
        "current_year": sp.current_year if sp else None,
        "current_semester": sp.current_semester if sp else None,
        "graduation_year": sp.graduation_year if sp else None,
        "cgpa": float(sp.cgpa) if sp and sp.cgpa is not None else None,
        "has_backlogs": sp.has_backlogs if sp else None,
        "preferred_roles": sp.preferred_roles if sp else [],
        "preferred_locations": sp.preferred_locations if sp else [],
        "work_arrangement": sp.work_arrangement if sp else "any",
        "experience_months": sp.experience_months if sp else 0,
        "visibility": sp.visibility if sp else "public",
        "onboarding_completed": sp.onboarding_completed if sp else False,
        "onboarding_step": sp.onboarding_step if sp else 1,
        "social_links": sp.social_links if sp else {},
        "skills": skills,
        "educations": [{"id": e.id, "institution_name": e.institution_name, "degree": e.degree, "branch": e.branch, "end_year": e.end_year, "grade": e.grade} for e in edus],
        "experiences": [{"id": x.id, "company_name": x.company_name, "title": x.title, "start_date": x.start_date, "end_date": x.end_date, "description": x.description} for x in exps],
        "projects": [{"id": p.id, "title": p.title, "description": p.description, "tech_stack": p.tech_stack, "repo_url": p.repo_url} for p in projs],
        "certifications": [{"id": c.id, "name": c.name, "issuer": c.issuer, "issued_at": c.issued_at} for c in certs],
        "default_resume": {"id": resumes[0].id, "file_name": resumes[0].file_name} if resumes else None,
        "profile_verification": serialize_profile_verification_summary(db, user.id),
        "completion_percent": int((completed / total) * 100),
    }


@router.get("/me")
def get_my_profile(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_student_profile(user, db)


@router.put("/me")
def update_my_profile(payload: StudentProfileUpdate, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    sp = db.get(StudentProfile, user.id)
    if not sp:
        sp = StudentProfile(user_id=user.id)
        db.add(sp)

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone
    for field in (
        "college_name", "headline", "bio", "degree", "branch", "current_year",
        "current_semester", "graduation_year", "cgpa", "has_backlogs",
        "preferred_roles", "preferred_locations",
        "work_arrangement", "experience_months", "visibility",
        "onboarding_completed", "onboarding_step", "social_links",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(sp, field, val)

    if payload.skills is not None:
        db.query(UserSkill).filter_by(user_id=user.id).delete()
        for raw_name in payload.skills:
            name = raw_name.strip()
            if not name:
                continue
            sk = db.query(Skill).filter_by(name=name).first()
            if not sk:
                sk = Skill(name=name)
                db.add(sk)
                db.flush()
            db.add(UserSkill(user_id=user.id, skill_id=sk.id))

    db.commit()
    return _serialize_student_profile(user, db)


@router.get("/me/growth")
def get_growth_roadmap(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    sp = db.get(StudentProfile, user.id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=user.id).all() if us.skill]
    apps_count = db.query(Application).filter_by(user_id=user.id).count()
    resumes_count = db.query(Resume).filter_by(user_id=user.id).count()

    roles_hint = " ".join(sp.preferred_roles) if sp and sp.preferred_roles else ""
    stream_key = detect_education_stream(sp.degree if sp else None, sp.branch if sp else None, roles_hint)
    stream_cfg = EDUCATION_STREAMS[stream_key]
    recommended = [s for s in stream_cfg["core_skills"] if s.lower() not in {k.lower() for k in skills}]
    guidance = stream_cfg["roadmap_focus"]

    ai_growth = chat_json(
        MASTRY_GROWTH_ROADMAP_PROMPT,
        (
            f"Degree: {sp.degree if sp else 'Undeclared'}, Branch: {sp.branch if sp else 'Undeclared'}, "
            f"Current Year: {sp.current_year if sp else 'Student'}, Graduation: {sp.graduation_year if sp else '2027'}\n"
            f"Preferred Roles: {roles_hint or 'Career starter'}\nVerified Skills: {', '.join(skills) or 'None yet'}"
        ),
    )
    if ai_growth and isinstance(ai_growth.get("recommended_skills"), list):
        ai_rec = [str(s).strip() for s in ai_growth["recommended_skills"] if str(s).strip() and str(s).strip().lower() not in {k.lower() for k in skills}]
        if ai_rec:
            recommended = ai_rec[:7]
    if ai_growth and isinstance(ai_growth.get("stream_guidance"), str) and ai_growth["stream_guidance"].strip():
        guidance = ai_growth["stream_guidance"].strip()

    return {
        "stream": stream_cfg["label"],
        "stream_guidance": guidance,
        "skills": skills,
        "recommended_skills": recommended,
        "roadmap": [
            {"stage": "1. Foundation & Academic Profile", "completed": bool(sp and sp.degree and skills), "detail": f"Complete degree, branch, CGPA, and core skills for {stream_cfg['label']}."},
            {"stage": "2. Master Default Resume", "completed": resumes_count > 0, "detail": "Upload your default resume so AI Career Agent can tailor versions truthfully per JD."},
            {"stage": "3. AI Career Agent Applications", "completed": apps_count > 0, "detail": "Review AI-tailored resumes and submit approved applications."},
            {"stage": "4. Mock Interviews & Placement Readiness", "completed": False, "detail": guidance},
        ],
    }


@router.get("/me/export")
def export_my_data(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    """DPDP Data Principal export: return the authenticated user's own stored records as JSON."""
    profile_data = _serialize_student_profile(user, db)
    resumes = db.query(Resume).filter_by(user_id=user.id).order_by(Resume.created_at.desc()).all()
    apps = db.query(Application).filter_by(user_id=user.id).order_by(Application.created_at.desc()).all()
    consents = db.query(UserConsent).filter_by(user_id=user.id).order_by(UserConsent.granted_at.desc()).all()
    memories = (
        db.query(AIMemoryItem)
        .filter_by(user_id=user.id, is_active=True)
        .order_by(AIMemoryItem.updated_at.desc())
        .all()
    )

    bundle = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "data_principal_id": user.id,
        "account_type": user.account_type,
        "account_status": user.status,
        "profile": profile_data,
        "resumes": [
            {
                "id": r.id,
                "title": r.title,
                "file_name": r.file_name,
                "file_type": r.file_type,
                "file_size_bytes": r.file_size_bytes,
                "is_default": r.is_default,
                "parsed_status": r.parsed_status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in resumes
        ],
        "applications": [
            {
                "id": a.id,
                "job_id": a.job_id,
                "status": a.status,
                "submission_channel": a.submission_channel,
                "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
            }
            for a in apps
        ],
        "consents": [
            {
                "id": c.id,
                "consent_type": c.consent_type,
                "version": c.version,
                "granted": c.granted,
                "granted_at": c.granted_at.isoformat() if c.granted_at else None,
            }
            for c in consents
        ],
        "ai_memory_items": [
            {
                "id": m.id,
                "category": m.category,
                "memory_key": m.memory_key,
                "memory_value": m.memory_value,
                "provenance": m.provenance,
                "updated_at": m.updated_at.isoformat() if m.updated_at else None,
            }
            for m in memories
        ],
    }
    return Response(
        content=json.dumps(bundle, indent=2, default=str),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="mastry-data-export.json"'},
    )


@router.delete("/me")
def delete_my_account(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    user.status = "deleted"
    db.commit()
    return {"message": "Account marked for deletion in accordance with DPDP data-principal rules."}
