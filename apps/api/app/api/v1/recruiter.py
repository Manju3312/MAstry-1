from __future__ import annotations

import logging
import re
import secrets
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse, Response
from sqlalchemy.orm import Session
from app.auth.dependencies import get_member_org, require_roles, require_verified_org
from app.core.config import settings
from app.core.database import get_db
from app.core.security import validate_role_email
from app.integrations.email import email_configured, send_transactional_email
from app.integrations.email_templates import application_status_email, interview_invite_email, org_verification_email
from app.integrations.supabase_client import upload_private_object
from app.models.entities import (
    Application,
    ApplicationAnswer,
    ApplicationEvent,
    AuditLog,
    CandidateNote,
    Education,
    Experience,
    Job,
    JobApplicationQuestion,
    JobSkill,
    JobStatusHistory,
    JobVerification,
    Notification,
    Opportunity,
    OpportunityApplication,
    Organization,
    OrganizationMember,
    OrganizationVerification,
    Profile,
    Project,
    RecruiterInterview,
    ResumeVersion,
    Role,
    StudentProfile,
    UserRole,
    UserSkill,
)

logger = logging.getLogger("mastry.recruiter")
from app.schemas.payloads import (
    CompanyUpdateRequest,
    JobCreateRequest,
    JobQuestionPayload,
    JobQuestionsReorderRequest,
    JobUpdateRequest,
    OrgVerificationRequest,
    StageUpdateRequest,
)
from app.services.application_requirements import (
    normalize_application_requirements,
    serialize_custom_question,
    validate_custom_question_fields,
)
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/recruiter", tags=["recruiter"])

ALLOWED_STAGES = {"submitted", "under_review", "shortlisted", "assessment", "interview", "selected", "rejected"}


def _notify_admins(db: Session, event: str, detail: str) -> None:
    """Email all active platform admins about verification/security events."""
    if not email_configured():
        return
    try:
        from app.integrations.email_templates import admin_alert_email
        admin_role = db.query(Role).filter_by(name="admin").first()
        if not admin_role:
            return
        admin_ids = [ur.user_id for ur in db.query(UserRole).filter_by(role_id=admin_role.id, status="active").all()]
        for prof in db.query(Profile).filter(Profile.id.in_(admin_ids)).all() if admin_ids else []:
            if not prof.email:
                continue
            subj, html, text = admin_alert_email(event, detail, f"{settings.primary_web_origin}/admin")
            send_transactional_email(prof.email, subj, html, text, db=db, user_id=prof.id, category="announcement", idempotency_key=f"admin-alert-{event}-{prof.id}-{int(datetime.now(timezone.utc).timestamp())}", background=True)
        db.commit()
    except Exception:
        logger.exception("Failed to send admin alert email")


@router.get("/dashboard")
def recruiter_dashboard(user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "employer")
    if not is_verified:
        return {
            "organization": {"id": org.id, "name": org.name, "verification_status": org.verification_status},
            "pending_verification": True,
            "active_jobs": 0,
            "total_jobs": 0,
            "active_opportunities": 0,
            "total_opportunities": 0,
            "total_applications": 0,
            "submitted": 0,
            "under_review": 0,
            "shortlisted": 0,
            "interviews": 0,
            "selected": 0,
            "jobs": [],
        }
    jobs = db.query(Job).filter_by(organization_id=org.id).order_by(Job.created_at.desc()).all()
    apps = [a for a in db.query(Application).filter_by(organization_id=org.id).all() if a.status != "draft"]
    opps = db.query(Opportunity).filter_by(organization_id=org.id).all()
    counts_by_job: dict[str, int] = {}
    for a in apps:
        counts_by_job[a.job_id] = counts_by_job.get(a.job_id, 0) + 1
    return {
        "organization": {"id": org.id, "name": org.name, "verification_status": org.verification_status},
        "pending_verification": False,
        "active_jobs": sum(1 for j in jobs if j.status == "published"),
        "total_jobs": len(jobs),
        "active_opportunities": sum(1 for o in opps if o.published),
        "total_opportunities": len(opps),
        "total_applications": len(apps),
        "submitted": sum(1 for a in apps if a.status == "submitted"),
        "under_review": sum(1 for a in apps if a.status == "under_review"),
        "shortlisted": sum(1 for a in apps if a.status == "shortlisted"),
        "interviews": sum(1 for a in apps if a.status == "interview"),
        "selected": sum(1 for a in apps if a.status == "selected"),
        "jobs": [
            {
                "id": j.id,
                "slug": j.slug,
                "title": j.title,
                "employment_type": j.employment_type,
                "status": j.status,
                "verification_status": j.verification_status,
                "city": j.city,
                "work_mode": j.work_mode,
                "applicants_count": counts_by_job.get(j.id, 0),
            }
            for j in jobs
        ],
    }


@router.get("/company")
def get_company(user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    om = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.user_id == user.id, OrganizationMember.status != "rejected")
        .first()
    )
    if not om:
        raise HTTPException(404, "No employer organization linked.")
    org = db.get(Organization, om.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    members = db.query(OrganizationMember).filter_by(organization_id=org.id).all()

    def _member_email(user_id: str) -> str:
        prof = db.get(Profile, user_id)
        return prof.email if prof else ""

    return {
        "id": org.id,
        "name": org.name,
        "legal_name": org.legal_name,
        "slug": org.slug,
        "website": org.website,
        "official_email": org.official_email,
        "industry": org.industry,
        "city": org.city,
        "state": org.state,
        "description": org.description,
        "verification_status": org.verification_status,
        "team": [{"id": m.id, "user_id": m.user_id, "role": m.role, "status": m.status, "email": _member_email(m.user_id)} for m in members],
    }


@router.get("/jobs")
def list_recruiter_jobs(user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "employer")
    if not is_verified:
        return []
    jobs = db.query(Job).filter_by(organization_id=org.id).order_by(Job.created_at.desc()).all()
    return [
        {
            "id": j.id,
            "title": j.title,
            "slug": j.slug,
            "employment_type": j.employment_type,
            "work_mode": j.work_mode,
            "city": j.city,
            "status": j.status,
            "verification_status": j.verification_status,
            "applicants_count": db.query(Application).filter(Application.job_id == j.id, Application.status != "draft").count(),
            "created_at": j.created_at.isoformat(),
        }
        for j in jobs
    ]


@router.post("/jobs", status_code=201)
def create_job(payload: JobCreateRequest, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    base_slug = re.sub(r"[^a-z0-9]+", "-", payload.title.lower()).strip("-")[:50] or "job"
    slug = f"{base_slug}-{secrets.token_hex(3)}"
    if payload.publish_immediately:
        initial_status = "published"
        ver_status = "verified"
    elif payload.submit_for_review:
        initial_status = "pending_review"
        ver_status = "pending"
    else:
        initial_status = "draft"
        ver_status = "pending"
    deadline_dt = None
    if payload.deadline_at:
        try:
            deadline_dt = datetime.fromisoformat(payload.deadline_at.replace("Z", "+00:00"))
        except ValueError:
            deadline_dt = None
    clean_reqs = normalize_application_requirements(payload.application_requirements)
    clean_questions_in = payload.custom_questions or []
    mirrored_screening: list[str] = []
    if clean_questions_in:
        mirrored_screening = [q.question_text.strip() for q in clean_questions_in if q.question_text.strip()][:25]
    else:
        mirrored_screening = [q.strip() for q in (payload.screening_questions or []) if q and q.strip()][:10]

    job = Job(
        organization_id=org.id,
        created_by=user.id,
        title=payload.title.strip(),
        slug=slug,
        description=payload.description.strip(),
        responsibilities=payload.responsibilities,
        education_criteria=payload.education_criteria,
        employment_type=payload.employment_type,
        work_mode=payload.work_mode,
        city=payload.city,
        state=payload.state,
        country=payload.country,
        experience_min_months=payload.experience_min_months,
        experience_max_months=payload.experience_max_months,
        salary_min=payload.salary_min,
        salary_max=payload.salary_max,
        graduation_years=payload.graduation_years,
        eligibility_rules=payload.eligibility_rules,
        application_requirements=clean_reqs,
        screening_questions=mirrored_screening,
        application_channel=payload.application_channel,
        external_url=payload.external_url,
        deadline_at=deadline_dt,
        status=initial_status,
        verification_status=ver_status,
    )
    db.add(job)
    db.flush()

    created_q_rows: list[JobApplicationQuestion] = []
    if clean_questions_in:
        for idx, q_in in enumerate(clean_questions_in):
            try:
                qtxt, qtype, qopts = validate_custom_question_fields(q_in.question_text, q_in.question_type, q_in.options)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            qr = JobApplicationQuestion(
                job_id=job.id,
                question_text=qtxt,
                question_description=(q_in.question_description or "").strip() or None,
                question_type=qtype,
                options=qopts,
                is_required=bool(q_in.is_required),
                display_order=int(q_in.display_order if q_in.display_order is not None else idx),
            )
            db.add(qr)
            created_q_rows.append(qr)
    else:
        for idx, qstr in enumerate(mirrored_screening):
            qr = JobApplicationQuestion(
                job_id=job.id,
                question_text=qstr,
                question_type="long_answer",
                options=[],
                is_required=True,
                display_order=idx,
            )
            db.add(qr)
            created_q_rows.append(qr)
    for s in payload.required_skills:
        if s.strip():
            db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=True))
    for s in payload.preferred_skills:
        if s.strip():
            db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=False))
    db.add(JobStatusHistory(job_id=job.id, previous_status=None, new_status=initial_status, changed_by=user.id, note="Published by verified recruiter" if payload.publish_immediately else "Created by recruiter"))
    if payload.submit_for_review and not payload.publish_immediately:
        db.add(
            JobVerification(
                job_id=job.id,
                submitted_by=user.id,
                status="pending",
                verification_method="native_submission",
                note="Submitted on job creation",
            )
        )
    db.add(AuditLog(actor_user_id=user.id, action="recruiter_job_created", resource_type="job", resource_id=job.id))
    db.commit()
    realtime_hub.emit(f"org:{org.id}", "job.updated", {"id": job.id, "title": job.title, "status": job.status})
    if job.status == "published" and job.verification_status == "verified":
        realtime_hub.emit("public:marketplace", "job.published", {"id": job.id, "slug": job.slug, "title": job.title})
    elif job.status == "pending_review":
        realtime_hub.emit("admin:queues", "verification.updated", {"kind": "job", "id": job.id})
    return {"id": job.id, "slug": job.slug, "title": job.title, "status": job.status, "verification_status": job.verification_status}


@router.patch("/jobs/{job_id}")
def update_recruiter_job(
    job_id: str,
    payload: JobUpdateRequest,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")

    for field in (
        "title", "description", "responsibilities", "education_criteria",
        "employment_type", "work_mode", "city", "state", "country",
        "experience_min_months", "experience_max_months", "salary_min",
        "salary_max", "graduation_years", "eligibility_rules",
        "application_channel", "external_url",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(job, field, val.strip() if isinstance(val, str) else val)

    if payload.application_requirements is not None:
        job.application_requirements = normalize_application_requirements(payload.application_requirements)
    if payload.deadline_at is not None:
        try:
            job.deadline_at = datetime.fromisoformat(payload.deadline_at.replace("Z", "+00:00")) if payload.deadline_at else None
        except ValueError as exc:
            raise HTTPException(422, "Invalid deadline_at ISO timestamp.") from exc

    if payload.required_skills is not None or payload.preferred_skills is not None:
        db.query(JobSkill).filter_by(job_id=job.id).delete()
        for s in (payload.required_skills or []):
            if s.strip():
                db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=True))
        for s in (payload.preferred_skills or []):
            if s.strip():
                db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=False))

    # Safe sync of custom_questions without overwriting historical answers
    if payload.custom_questions is not None:
        existing_rows = {
            q.id: q for q in db.query(JobApplicationQuestion).filter_by(job_id=job.id).all()
        }
        answered_qids = {
            r[0]
            for r in db.query(ApplicationAnswer.question_id)
            .filter(ApplicationAnswer.question_id.in_(list(existing_rows.keys())))
            .all()
            if r[0]
        } if existing_rows else set()
        seen_ids: set[str] = set()
        mirrored: list[str] = []
        for idx, q_in in enumerate(payload.custom_questions):
            try:
                qtxt, qtype, qopts = validate_custom_question_fields(q_in.question_text, q_in.question_type, q_in.options)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            mirrored.append(qtxt)
            if q_in.id and q_in.id in existing_rows:
                row = existing_rows[q_in.id]
                seen_ids.add(row.id)
                if row.id not in answered_qids:
                    row.question_text = qtxt
                    row.question_description = (q_in.question_description or "").strip() or None
                    row.question_type = qtype
                    row.options = qopts
                    row.is_required = bool(q_in.is_required)
                row.display_order = idx
            else:
                nr = JobApplicationQuestion(
                    job_id=job.id,
                    question_text=qtxt,
                    question_description=(q_in.question_description or "").strip() or None,
                    question_type=qtype,
                    options=qopts,
                    is_required=bool(q_in.is_required),
                    display_order=idx,
                )
                db.add(nr)
        for qid, row in existing_rows.items():
            if qid not in seen_ids and qid not in answered_qids:
                db.delete(row)
        job.screening_questions = mirrored

    # Editing an approved/published or rejected job requires re-verification; recruiter cannot self-publish.
    if job.status == "published" or job.verification_status in {"verified", "rejected", "changes_requested"}:
        prev = job.status
        job.status = "pending_review"
        job.verification_status = "pending"
        db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status="pending_review", changed_by=user.id, note="Edited; re-queued for verification"))

    db.add(AuditLog(actor_user_id=user.id, action="recruiter_job_updated", resource_type="job", resource_id=job.id))
    db.commit()
    realtime_hub.emit(f"org:{org.id}", "job.updated", {"id": job.id, "title": job.title, "status": job.status})
    if job.status == "pending_review":
        realtime_hub.emit("admin:queues", "verification.updated", {"kind": "job", "id": job.id})
    return {"id": job.id, "title": job.title, "status": job.status, "verification_status": job.verification_status}


@router.delete("/jobs/{job_id}")
def delete_recruiter_job(
    job_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    from app.models.entities import (
        AICoverLetter,
        AgentApproval,
        ApplicationConsent,
        JobMatch,
        JobVerification,
        ResumeAnalysis,
        SavedJob,
    )
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")

    # Explicit cleanup for SQLite parity (Postgres also has ON DELETE CASCADE / SET NULL)
    app_ids = [a.id for a in db.query(Application).filter_by(job_id=job.id).all()]
    if app_ids:
        db.query(ApplicationAnswer).filter(ApplicationAnswer.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(ApplicationEvent).filter(ApplicationEvent.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(ApplicationConsent).filter(ApplicationConsent.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(CandidateNote).filter(CandidateNote.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(RecruiterInterview).filter(RecruiterInterview.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(AgentApproval).filter(AgentApproval.application_id.in_(app_ids)).update({"application_id": None}, synchronize_session=False)
        db.query(Application).filter_by(job_id=job.id).delete()
    db.query(JobApplicationQuestion).filter_by(job_id=job.id).delete()
    db.query(JobSkill).filter_by(job_id=job.id).delete()
    db.query(JobStatusHistory).filter_by(job_id=job.id).delete()
    db.query(JobVerification).filter_by(job_id=job.id).delete()
    db.query(JobMatch).filter_by(job_id=job.id).delete()
    db.query(ResumeAnalysis).filter_by(job_id=job.id).delete()
    db.query(SavedJob).filter_by(job_id=job.id).delete()
    db.query(AgentApproval).filter_by(job_id=job.id).delete()
    db.query(ResumeVersion).filter_by(job_id=job.id).update({"job_id": None})
    db.query(AICoverLetter).filter_by(job_id=job.id).update({"job_id": None})
    db.delete(job)
    db.add(AuditLog(actor_user_id=user.id, action="recruiter_job_deleted", resource_type="job", resource_id=job_id))
    db.commit()
    realtime_hub.emit(f"org:{org.id}", "job.updated", {"id": job_id, "deleted": True})
    realtime_hub.emit("public:marketplace", "job.published", {"id": job_id, "deleted": True})
    return {"deleted": True, "id": job_id}


@router.post("/jobs/{job_id}/submit-verification", status_code=201)
async def submit_job_verification(
    job_id: str,
    verification_method: str = Form("native_submission"),
    note: str = Form(""),
    evidence: UploadFile | None = File(None),
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")

    evidence_path: str | None = None
    if evidence is not None and evidence.filename:
        ext = Path(evidence.filename).suffix.lower()
        if ext not in {".pdf", ".png", ".jpg", ".jpeg", ".webp"}:
            raise HTTPException(422, "Only PDF, PNG, JPG, and WEBP evidence files are allowed.")
        raw = await evidence.read()
        if len(raw) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"File exceeds {settings.max_upload_mb}MB limit.")
        evidence_path = f"{job.id}/{uuid4().hex}{ext}"
        upload_private_object(
            "job-verification-private",
            evidence_path,
            raw,
            evidence.content_type or "application/octet-stream",
        )

    prev = job.status
    job.status = "pending_review"
    job.verification_status = "pending"
    jv = JobVerification(
        job_id=job.id,
        submitted_by=user.id,
        status="pending",
        verification_method=verification_method.strip() or "native_submission",
        note=note.strip() or None,
        evidence_object_path=evidence_path,
    )
    db.add(jv)
    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status="pending_review", changed_by=user.id, note="Submitted for job verification"))
    db.add(AuditLog(actor_user_id=user.id, action="job_verification_submitted", resource_type="job", resource_id=job.id))
    db.commit()
    _notify_admins(db, "Job verification submitted", f"{org.name} submitted job '{job.title}' ({job.id}) for verification.")
    return {"id": jv.id, "job_id": job.id, "status": jv.status, "job_status": job.status, "verification_status": job.verification_status}


@router.get("/applicants")
def list_applicants(job_id: str | None = None, user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "employer")
    if not is_verified:
        return []
    q = db.query(Application).filter(Application.organization_id == org.id, Application.status != "draft")
    if job_id:
        q = q.filter(Application.job_id == job_id)
    rows = q.order_by(Application.created_at.desc()).all()
    out = []
    for a in rows:
        cand = db.get(Profile, a.user_id)
        sp = db.get(StudentProfile, a.user_id)
        job = db.get(Job, a.job_id)
        rv = db.get(ResumeVersion, a.resume_version_id) if a.resume_version_id else None
        answers = db.query(ApplicationAnswer).filter_by(application_id=a.id).all()
        snap = a.application_snapshot or {}
        snap_p = snap.get("personal") or {}
        out.append({
            "id": a.id,
            "job_id": a.job_id,
            "job_title": job.title if job else "Role",
            "candidate_id": a.user_id,
            "candidate_name": snap_p.get("full_name") or (cand.full_name if cand else "Candidate"),
            "candidate_email": snap_p.get("email") or (cand.email if cand else ""),
            "candidate_phone": snap_p.get("phone") or (cand.phone if cand else None),
            "headline": sp.headline if sp else None,
            "status": a.status,
            "resume_id": a.resume_id,
            "resume_version_id": a.resume_version_id,
            "resume_title": rv.title if rv else None,
            "ats_score": rv.ats_score if rv else None,
            "application_snapshot": snap,
            "answers": [
                {
                    "question_id": ans.question_id,
                    "question": ans.question_text_snapshot or ans.question_text,
                    "answer": ans.answer_text,
                    "answer_json": ans.answer_json,
                }
                for ans in answers
            ],
            "submitted_at": a.submitted_at.isoformat() if a.submitted_at else a.created_at.isoformat(),
        })
    return out


@router.patch("/applications/{application_id}/stage")
def update_application_stage(application_id: str, payload: StageUpdateRequest, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    app_row = db.get(Application, application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Application not found in your organization.")
    if payload.status not in ALLOWED_STAGES:
        raise HTTPException(422, f"Invalid stage '{payload.status}'.")
    if app_row.status == "withdrawn":
        raise HTTPException(409, "Cannot update stage for a withdrawn application.")
    prev = app_row.status
    app_row.status = payload.status
    reply_note = (payload.note or "").strip() or f"Moved to {payload.status.replace('_', ' ')}"
    db.add(ApplicationEvent(application_id=app_row.id, event_type="stage_updated", previous_status=prev, new_status=payload.status, actor_user_id=user.id, source="recruiter", note=reply_note))
    db.add(Notification(user_id=app_row.user_id, title="Application update from recruiter", body=f"Status: {payload.status.replace('_', ' ').title()} — {reply_note}", kind="application", action_url="/dashboard/applications"))
    cand = db.get(Profile, app_row.user_id)
    job = db.get(Job, app_row.job_id)
    db.commit()
    email_sent = False
    if email_configured() and cand and cand.email and job:
        subj, html, text = application_status_email(
            cand.full_name,
            job.title,
            org.name,
            payload.status,
            settings.primary_web_origin,
            reply_message=(payload.note or "").strip(),
        )
        send_transactional_email(
            cand.email,
            subj,
            html,
            text,
            db=db,
            user_id=cand.id,
            category="application_update",
            idempotency_key=f"stage-{app_row.id}-{payload.status}-{secrets.token_hex(4)}",
            background=True,
        )
        email_sent = True
    realtime_hub.emit(
        f"user:{app_row.user_id}",
        "application.updated",
        {"id": app_row.id, "status": app_row.status, "note": reply_note},
    )
    realtime_hub.emit(
        f"org:{org.id}",
        "application.updated",
        {"id": app_row.id, "status": app_row.status, "note": reply_note},
    )
    return {"id": app_row.id, "status": app_row.status, "note": reply_note, "email_queued": email_sent}


@router.post("/applications/{application_id}/notes", status_code=201)
def add_candidate_note(application_id: str, note: str, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    app_row = db.get(Application, application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Application not found.")
    row = CandidateNote(application_id=app_row.id, author_id=user.id, note=note)
    db.add(row)
    db.commit()
    return {"id": row.id, "note": row.note}


@router.post("/applications/{application_id}/interviews", status_code=201)
def schedule_interview(application_id: str, title: str, scheduled_at: str, meeting_link: str = "", user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    app_row = db.get(Application, application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Application not found.")
    if app_row.status in {"withdrawn", "rejected"}:
        raise HTTPException(409, f"Cannot schedule an interview for a '{app_row.status}' application.")
    try:
        dt = datetime.fromisoformat(scheduled_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(422, "Invalid scheduled_at ISO timestamp.") from exc
    prev_status = app_row.status
    iv = RecruiterInterview(application_id=app_row.id, scheduled_by=user.id, title=title, scheduled_at=dt, meeting_link=meeting_link)
    db.add(iv)
    app_row.status = "interview"
    db.add(ApplicationEvent(application_id=app_row.id, event_type="interview_scheduled", previous_status=prev_status, new_status="interview", actor_user_id=user.id, source="recruiter", note=f"{title} scheduled for {dt.strftime('%d %b %Y')}"))
    db.add(Notification(user_id=app_row.user_id, title="Interview scheduled", body=f"{title} scheduled for {dt.strftime('%d %b %Y')}.", kind="interview", action_url="/dashboard/applications"))
    cand = db.get(Profile, app_row.user_id)
    job = db.get(Job, app_row.job_id)
    db.commit()
    if email_configured() and cand and cand.email and job:
        subj, html, text = interview_invite_email(
            cand.full_name, job.title, org.name, title,
            dt.strftime("%d %b %Y, %H:%M UTC"), meeting_link, settings.primary_web_origin,
        )
        send_transactional_email(cand.email, subj, html, text, db=db, user_id=cand.id, category="interview", idempotency_key=f"interview-{iv.id}", background=True)
    iv_payload = {"id": iv.id, "application_id": app_row.id, "title": iv.title, "scheduled_at": iv.scheduled_at.isoformat(), "meeting_link": meeting_link}
    realtime_hub.emit(f"user:{app_row.user_id}", "interview.scheduled", iv_payload)
    realtime_hub.emit(f"org:{org.id}", "interview.scheduled", iv_payload)
    return {"id": iv.id, "title": iv.title, "scheduled_at": iv.scheduled_at.isoformat()}


@router.put("/company")
def update_company(payload: CompanyUpdateRequest, user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    om = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.user_id == user.id,
            OrganizationMember.status != "rejected",
            OrganizationMember.role.in_(["employer_admin", "recruiter"]),
        )
        .first()
    )
    if not om:
        raise HTTPException(403, "Active or pending employer membership required.")
    org = db.get(Organization, om.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    if payload.official_email and (domain_err := validate_role_email(payload.official_email, "recruiter")):
        raise HTTPException(422, domain_err)
    for field in ("name", "legal_name", "website", "official_email", "industry", "company_size", "city", "state", "description"):
        val = getattr(payload, field)
        if val is not None:
            setattr(org, field, val.strip() if isinstance(val, str) else val)
    db.add(AuditLog(actor_user_id=user.id, action="company_updated", resource_type="organization", resource_id=org.id))
    db.commit()
    return {"id": org.id, "name": org.name, "verification_status": org.verification_status}


@router.post("/company/verification", status_code=201)
def submit_company_verification(payload: OrgVerificationRequest, user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    om = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.user_id == user.id, OrganizationMember.status != "rejected")
        .first()
    )
    if not om:
        raise HTTPException(403, "Employer organization membership required.")
    org = db.get(Organization, om.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    ov = OrganizationVerification(
        organization_id=org.id,
        submitted_by=user.id,
        registration_ref=payload.registration_ref.strip(),
        document_notes=payload.document_notes.strip(),
        status="pending",
    )
    db.add(ov)
    db.add(AuditLog(actor_user_id=user.id, action="verification_submitted", resource_type="organization", resource_id=org.id))
    db.commit()
    _notify_admins(db, "Organization verification submitted", f"{org.name} ({org.kind}) submitted verification documents.")
    return {"id": ov.id, "status": ov.status, "organization_status": org.verification_status}


@router.get("/jobs/{job_id}")
def get_recruiter_job(job_id: str, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    skills = db.query(JobSkill).filter_by(job_id=job.id).all()
    verifications = (
        db.query(JobVerification)
        .filter_by(job_id=job.id)
        .order_by(JobVerification.submitted_at.desc())
        .all()
    )
    questions = (
        db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc(), JobApplicationQuestion.created_at.asc())
        .all()
    )
    q_ids = [q.id for q in questions]
    answered_ids = (
        {
            r[0]
            for r in db.query(ApplicationAnswer.question_id)
            .filter(ApplicationAnswer.question_id.in_(q_ids))
            .all()
            if r[0]
        }
        if q_ids
        else set()
    )
    apps_count = db.query(Application).filter(Application.job_id == job.id, Application.status != "draft").count()
    return {
        "id": job.id,
        "title": job.title,
        "slug": job.slug,
        "description": job.description,
        "responsibilities": job.responsibilities,
        "education_criteria": job.education_criteria,
        "employment_type": job.employment_type,
        "work_mode": job.work_mode,
        "city": job.city,
        "state": job.state,
        "country": job.country,
        "experience_min_months": job.experience_min_months,
        "experience_max_months": job.experience_max_months,
        "salary_min": float(job.salary_min) if job.salary_min is not None else None,
        "salary_max": float(job.salary_max) if job.salary_max is not None else None,
        "graduation_years": job.graduation_years or [],
        "eligibility_rules": job.eligibility_rules or {},
        "application_requirements": normalize_application_requirements(job.application_requirements),
        "custom_questions": [{**serialize_custom_question(q), "is_locked": q.id in answered_ids} for q in questions],
        "screening_questions": job.screening_questions or [],
        "deadline_at": job.deadline_at.isoformat() if job.deadline_at else None,
        "application_channel": job.application_channel,
        "external_url": job.external_url,
        "status": job.status,
        "verification_status": job.verification_status,
        "required_skills": [s.skill_name for s in skills if s.is_required],
        "preferred_skills": [s.skill_name for s in skills if not s.is_required],
        "applicants_count": apps_count,
        "applications_count": apps_count,
        "has_applications": apps_count > 0,
        "verifications": [
            {
                "id": v.id,
                "status": v.status,
                "note": v.note,
                "verification_method": v.verification_method,
                "submitted_at": v.submitted_at.isoformat() if v.submitted_at else None,
                "reviewed_at": v.reviewed_at.isoformat() if v.reviewed_at else None,
            }
            for v in verifications
        ],
        "created_at": job.created_at.isoformat(),
    }


@router.put("/jobs/{job_id}")
def replace_recruiter_job(job_id: str, payload: JobCreateRequest, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    prev = job.status
    job.title = payload.title.strip()
    job.description = payload.description.strip()
    job.responsibilities = payload.responsibilities
    job.education_criteria = payload.education_criteria
    job.employment_type = payload.employment_type
    job.work_mode = payload.work_mode
    job.city = payload.city
    job.state = payload.state
    job.country = payload.country
    job.experience_min_months = payload.experience_min_months
    job.experience_max_months = payload.experience_max_months
    job.salary_min = payload.salary_min
    job.salary_max = payload.salary_max
    job.graduation_years = payload.graduation_years
    job.eligibility_rules = payload.eligibility_rules
    if payload.application_requirements is not None:
        job.application_requirements = normalize_application_requirements(payload.application_requirements)
    if payload.deadline_at is not None:
        try:
            job.deadline_at = datetime.fromisoformat(payload.deadline_at.replace("Z", "+00:00")) if payload.deadline_at else None
        except ValueError as exc:
            raise HTTPException(422, "Invalid deadline_at ISO timestamp.") from exc
    job.application_channel = payload.application_channel
    job.external_url = payload.external_url
    if job.status in {"published", "rejected"} or job.verification_status == "verified":
        job.status = "pending_review"
        job.verification_status = "pending"
    elif payload.submit_for_review and job.status == "draft":
        job.status = "pending_review"
    db.query(JobSkill).filter_by(job_id=job.id).delete()
    for s in payload.required_skills:
        if s.strip():
            db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=True))
    for s in payload.preferred_skills:
        if s.strip():
            db.add(JobSkill(job_id=job.id, skill_name=s.strip(), is_required=False))
    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status=job.status, changed_by=user.id, note="Updated by recruiter"))
    db.add(AuditLog(actor_user_id=user.id, action="recruiter_job_updated", resource_type="job", resource_id=job.id))
    db.commit()
    return {"id": job.id, "title": job.title, "status": job.status}


@router.get("/applicants/{application_id}")
def get_applicant_detail(application_id: str, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    app_row = db.get(Application, application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Application not found in your organization.")
    cand = db.get(Profile, app_row.user_id)
    sp = db.get(StudentProfile, app_row.user_id)
    job = db.get(Job, app_row.job_id)
    rv = db.get(ResumeVersion, app_row.resume_version_id) if app_row.resume_version_id else None
    answers = db.query(ApplicationAnswer).filter_by(application_id=app_row.id).all()
    notes = db.query(CandidateNote).filter_by(application_id=app_row.id).order_by(CandidateNote.created_at.desc()).all()
    interviews = db.query(RecruiterInterview).filter_by(application_id=app_row.id).order_by(RecruiterInterview.scheduled_at.asc()).all()
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=app_row.user_id).all() if us.skill]
    edus = db.query(Education).filter_by(user_id=app_row.user_id).all()
    exps = db.query(Experience).filter_by(user_id=app_row.user_id).all()
    projs = db.query(Project).filter_by(user_id=app_row.user_id).all()
    return {
        "id": app_row.id,
        "status": app_row.status,
        "job": {"id": job.id, "title": job.title} if job else None,
        "candidate": {
            "id": cand.id if cand else "",
            "full_name": cand.full_name if cand else "Candidate",
            "email": cand.email if cand else "",
            "phone": cand.phone if cand else None,
            "headline": sp.headline if sp else None,
            "college_name": sp.college_name if sp else None,
            "degree": sp.degree if sp else None,
            "branch": sp.branch if sp else None,
            "graduation_year": sp.graduation_year if sp else None,
            "cgpa": float(sp.cgpa) if sp and sp.cgpa is not None else None,
            "skills": skills,
            "educations": [{"institution_name": e.institution_name, "degree": e.degree, "branch": e.branch, "end_year": e.end_year} for e in edus],
            "experiences": [{"company_name": x.company_name, "title": x.title, "description": x.description} for x in exps],
            "projects": [{"title": p.title, "description": p.description, "tech_stack": p.tech_stack} for p in projs],
        },
        "resume_id": app_row.resume_id,
        "resume_version": {"id": rv.id, "title": rv.title, "ats_score": rv.ats_score, "content_markdown": rv.content_markdown} if rv else None,
        "application_snapshot": app_row.application_snapshot or {},
        "answers": [
            {
                "question_id": a.question_id,
                "question": a.question_text_snapshot or a.question_text,
                "answer": a.answer_text,
                "answer_json": a.answer_json,
            }
            for a in answers
        ],
        "notes": [{"id": n.id, "note": n.note, "created_at": n.created_at.isoformat()} for n in notes],
        "interviews": [{"id": iv.id, "title": iv.title, "scheduled_at": iv.scheduled_at.isoformat(), "meeting_link": iv.meeting_link, "status": iv.status} for iv in interviews],
    }


@router.get("/applicants/{application_id}/resume/download")
def download_applicant_resume(application_id: str, user: Profile = Depends(require_roles("recruiter", "employer_admin")), db: Session = Depends(get_db)):
    from app.models.entities import Resume
    from app.integrations.supabase_client import get_supabase_admin
    org = require_verified_org(user, db, "employer")
    app_row = db.get(Application, application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Application not found in your organization.")
    if app_row.resume_id:
        direct_resume = db.get(Resume, app_row.resume_id)
        if direct_resume:
            if direct_resume.storage_path.startswith("supabase://"):
                _, rest = direct_resume.storage_path.split("supabase://", 1)
                bucket, obj_key = rest.split("/", 1)
                client = get_supabase_admin()
                if client:
                    raw = client.storage.from_(bucket).download(obj_key)
                    return Response(
                        content=raw,
                        media_type=direct_resume.file_type or "application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="{direct_resume.file_name}"'},
                    )
            dp = Path(direct_resume.storage_path)
            if dp.exists():
                return Response(
                    content=dp.read_bytes(),
                    media_type=direct_resume.file_type or "application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{direct_resume.file_name}"'},
                )
    if app_row.resume_version_id:
        rv = db.get(ResumeVersion, app_row.resume_version_id)
        if rv and rv.content_markdown:
            return PlainTextResponse(
                rv.content_markdown,
                headers={"Content-Disposition": f'attachment; filename="resume-{application_id[:8]}.md"'},
            )
    resume = (
        db.query(Resume)
        .filter_by(user_id=app_row.user_id)
        .order_by(Resume.is_default.desc(), Resume.created_at.desc())
        .first()
    )
    if not resume:
        raise HTTPException(404, "No resume attached by candidate.")
    if resume.storage_path.startswith("supabase://"):
        _, rest = resume.storage_path.split("supabase://", 1)
        bucket, obj_key = rest.split("/", 1)
        client = get_supabase_admin()
        if client:
            raw = client.storage.from_(bucket).download(obj_key)
            return Response(
                content=raw,
                media_type=resume.file_type or "application/octet-stream",
                headers={"Content-Disposition": f'attachment; filename="{resume.file_name}"'},
            )
    p = Path(resume.storage_path)
    if p.exists():
        return Response(
            content=p.read_bytes(),
            media_type=resume.file_type or "application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{resume.file_name}"'},
        )
    return PlainTextResponse(
        resume.raw_text or resume.title,
        headers={"Content-Disposition": f'attachment; filename="{resume.file_name}.txt"'},
    )


@router.get("/interviews")
def list_recruiter_interviews(user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "employer")
    if not is_verified:
        return []
    apps = {a.id: a for a in db.query(Application).filter_by(organization_id=org.id).all()}
    if not apps:
        return []
    rows = db.query(RecruiterInterview).filter(RecruiterInterview.application_id.in_(list(apps.keys()))).order_by(RecruiterInterview.scheduled_at.asc()).all()
    out = []
    for iv in rows:
        app_row = apps.get(iv.application_id)
        cand = db.get(Profile, app_row.user_id) if app_row else None
        job = db.get(Job, app_row.job_id) if app_row else None
        out.append({
            "id": iv.id,
            "application_id": iv.application_id,
            "candidate_name": cand.full_name if cand else "Candidate",
            "job_title": job.title if job else "Role",
            "title": iv.title,
            "scheduled_at": iv.scheduled_at.isoformat(),
            "meeting_link": iv.meeting_link,
            "status": iv.status,
        })
    return out


@router.patch("/interviews/{interview_id}")
def update_recruiter_interview(
    interview_id: str,
    payload: dict,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    iv = db.get(RecruiterInterview, interview_id)
    if not iv:
        raise HTTPException(404, "Interview not found.")
    app_row = db.get(Application, iv.application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Interview not found in your organization.")
    if "title" in payload and str(payload["title"] or "").strip():
        iv.title = str(payload["title"]).strip()[:160]
    if "scheduled_at" in payload and payload["scheduled_at"]:
        try:
            iv.scheduled_at = datetime.fromisoformat(str(payload["scheduled_at"]).replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(422, "Invalid scheduled_at ISO timestamp.") from exc
    if "meeting_link" in payload:
        link = str(payload["meeting_link"] or "").strip()
        if link and not re.match(r"^https?://", link, re.IGNORECASE):
            raise HTTPException(422, "Meeting link must start with http:// or https://.")
        iv.meeting_link = link or None
    if "status" in payload:
        st = str(payload["status"] or "").strip().lower()
        if st not in {"scheduled", "completed", "cancelled", "rescheduled"}:
            raise HTTPException(422, "Invalid interview status.")
        iv.status = st
    db.add(
        Notification(
            user_id=app_row.user_id,
            title=f"Interview Updated: {iv.title}",
            body=f"Scheduled for {iv.scheduled_at.isoformat()} · Status: {iv.status.title()}",
            kind="interview",
            action_url="/dashboard/applications",
        )
    )
    db.commit()
    realtime_hub.emit(f"user:{app_row.user_id}", "interview.scheduled", {"id": iv.id, "title": iv.title, "status": iv.status})
    realtime_hub.emit(f"org:{org.id}", "interview.scheduled", {"id": iv.id, "status": iv.status})
    return {"id": iv.id, "title": iv.title, "scheduled_at": iv.scheduled_at.isoformat(), "meeting_link": iv.meeting_link, "status": iv.status}


@router.delete("/interviews/{interview_id}")
def delete_recruiter_interview(
    interview_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    iv = db.get(RecruiterInterview, interview_id)
    if not iv:
        raise HTTPException(404, "Interview not found.")
    app_row = db.get(Application, iv.application_id)
    if not app_row or app_row.organization_id != org.id:
        raise HTTPException(404, "Interview not found in your organization.")
    db.delete(iv)
    db.add(
        Notification(
            user_id=app_row.user_id,
            title=f"Interview Cancelled: {iv.title}",
            body=f"The scheduled interview '{iv.title}' has been cancelled by {org.name}.",
            kind="interview",
            action_url="/dashboard/applications",
        )
    )
    db.commit()
    realtime_hub.emit(f"user:{app_row.user_id}", "interview.scheduled", {"id": interview_id, "deleted": True})
    realtime_hub.emit(f"org:{org.id}", "interview.scheduled", {"id": interview_id, "deleted": True})
    return {"deleted": True, "id": interview_id}


@router.post("/team/invite", status_code=201)
def invite_team_member(email: str, role: str = "recruiter", user: Profile = Depends(require_roles("employer_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "employer")
    clean_email = email.lower().strip()
    if domain_err := validate_role_email(clean_email, "recruiter"):
        raise HTTPException(422, domain_err)
    member_user = db.query(Profile).filter_by(email=clean_email).first()
    if not member_user:
        raise HTTPException(404, "No existing user found with that email. Have them sign up as a recruiter first.")
    existing = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=member_user.id).first()
    if existing:
        return {"id": existing.id, "status": existing.status, "email": member_user.email}
    safe_role = role if role in {"recruiter", "employer_admin"} else "recruiter"
    om = OrganizationMember(organization_id=org.id, user_id=member_user.id, role=safe_role, status="pending")
    db.add(om)
    db.add(AuditLog(actor_user_id=user.id, action="team_member_invited", resource_type="organization", resource_id=org.id, detail={"email": clean_email, "role": safe_role}))
    db.commit()
    return {"id": om.id, "status": om.status, "email": member_user.email}


@router.get("/analytics")
def recruiter_analytics(user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "employer")
    if not is_verified:
        return {
            "total_jobs": 0,
            "total_applications": 0,
            "stages": {s: 0 for s in ["submitted", "under_review", "shortlisted", "assessment", "interview", "selected", "rejected"]},
            "per_job": [],
        }
    jobs = db.query(Job).filter_by(organization_id=org.id).all()
    apps = db.query(Application).filter(Application.organization_id == org.id, Application.status != "draft").all()
    stages = {s: sum(1 for a in apps if a.status == s) for s in ["submitted", "under_review", "shortlisted", "assessment", "interview", "selected", "rejected"]}
    per_job = [
        {"job_id": j.id, "title": j.title, "status": j.status, "applications": sum(1 for a in apps if a.job_id == j.id), "shortlisted": sum(1 for a in apps if a.job_id == j.id and a.status in {"shortlisted", "interview", "selected"})}
        for j in jobs
    ]
    return {"total_jobs": len(jobs), "total_applications": len(apps), "stages": stages, "per_job": per_job}


@router.get("/jobs/{job_id}/questions")
def list_job_questions(
    job_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    questions = (
        db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc(), JobApplicationQuestion.created_at.asc())
        .all()
    )
    q_ids = [q.id for q in questions]
    answered_ids = (
        {
            r[0]
            for r in db.query(ApplicationAnswer.question_id)
            .filter(ApplicationAnswer.question_id.in_(q_ids))
            .all()
            if r[0]
        }
        if q_ids
        else set()
    )
    return [{**serialize_custom_question(q), "is_locked": q.id in answered_ids} for q in questions]


@router.post("/jobs/{job_id}/questions", status_code=201)
def add_job_question(
    job_id: str,
    payload: JobQuestionPayload,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    try:
        qtxt, qtype, qopts = validate_custom_question_fields(payload.question_text, payload.question_type, payload.options)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    max_order = (
        db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .count()
    )
    qr = JobApplicationQuestion(
        job_id=job.id,
        question_text=qtxt,
        question_description=(payload.question_description or "").strip() or None,
        question_type=qtype,
        options=qopts,
        is_required=bool(payload.is_required),
        display_order=max_order,
    )
    db.add(qr)
    db.flush()
    job.screening_questions = [
        q.question_text
        for q in db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc())
        .all()
    ]
    db.commit()
    return {**serialize_custom_question(qr), "is_locked": False}


@router.patch("/jobs/{job_id}/questions/{question_id}")
def update_job_question(
    job_id: str,
    question_id: str,
    payload: JobQuestionPayload,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    qr = db.get(JobApplicationQuestion, question_id)
    if not qr or qr.job_id != job.id:
        raise HTTPException(404, "Question not found.")
    has_answers = db.query(ApplicationAnswer).filter_by(question_id=qr.id).first() is not None
    if has_answers:
        raise HTTPException(
            409,
            "This question already has submitted candidate answers and is locked to preserve historical integrity.",
        )
    try:
        qtxt, qtype, qopts = validate_custom_question_fields(payload.question_text, payload.question_type, payload.options)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    qr.question_text = qtxt
    qr.question_description = (payload.question_description or "").strip() or None
    qr.question_type = qtype
    qr.options = qopts
    qr.is_required = bool(payload.is_required)
    qr.display_order = int(payload.display_order)
    db.flush()
    job.screening_questions = [
        q.question_text
        for q in db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc())
        .all()
    ]
    db.commit()
    return {**serialize_custom_question(qr), "is_locked": False}


@router.delete("/jobs/{job_id}/questions/{question_id}")
def delete_job_question(
    job_id: str,
    question_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    qr = db.get(JobApplicationQuestion, question_id)
    if not qr or qr.job_id != job.id:
        raise HTTPException(404, "Question not found.")
    if db.query(ApplicationAnswer).filter_by(question_id=qr.id).first() is not None:
        raise HTTPException(
            409,
            "Cannot delete a question that already has submitted candidate answers.",
        )
    db.delete(qr)
    db.flush()
    job.screening_questions = [
        q.question_text
        for q in db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc())
        .all()
    ]
    db.commit()
    return {"deleted": True, "id": question_id}


@router.put("/jobs/{job_id}/questions/reorder")
def reorder_job_questions(
    job_id: str,
    payload: JobQuestionsReorderRequest,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")
    rows = {q.id: q for q in db.query(JobApplicationQuestion).filter_by(job_id=job.id).all()}
    for idx, qid in enumerate(payload.ordered_ids):
        if qid in rows:
            rows[qid].display_order = idx
    db.flush()
    ordered = (
        db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc())
        .all()
    )
    job.screening_questions = [q.question_text for q in ordered]
    db.commit()
    return [serialize_custom_question(q) for q in ordered]


@router.post("/jobs/{job_id}/ai-shortlist")
def ai_shortlist_job_applicants(
    job_id: str,
    payload: dict,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    """Score and rank submitted applicants against the job's JD + required skills + custom keywords.

    When `apply_shortlist=true`, moves qualifying (`submitted`/`reviewing`/`under_review`) candidates with
    `ats_score >= min_ats_score` into `shortlisted` and sends strictly that candidate's status email.
    Never automatically rejects any candidate.
    """
    from app.models.entities import Resume
    from app.services.ats import calculate_job_match_score

    org = require_verified_org(user, db, "employer")
    job = db.get(Job, job_id)
    if not job or job.organization_id != org.id:
        raise HTTPException(404, "Job not found in your organization.")

    try:
        min_score = max(0, min(100, int(payload.get("min_ats_score", 65))))
    except (TypeError, ValueError):
        min_score = 65

    raw_kw = payload.get("keywords") or []
    if isinstance(raw_kw, str):
        custom_keywords = [k.strip() for k in raw_kw.split(",") if k.strip()]
    elif isinstance(raw_kw, list):
        custom_keywords = [str(k).strip() for k in raw_kw if str(k).strip()]
    else:
        custom_keywords = []
    apply_shortlist = bool(payload.get("apply_shortlist", False))

    apps = (
        db.query(Application)
        .filter(
            Application.organization_id == org.id,
            Application.job_id == job.id,
            Application.status.notin_(["draft", "withdrawn"]),
        )
        .all()
    )

    ranked: list[dict] = []
    newly_shortlisted = 0
    shortlisted_notifications: list[tuple[str, str, str, int]] = []

    for a in apps:
        cand = db.get(Profile, a.user_id)
        sp = db.get(StudentProfile, a.user_id)
        rv = db.get(ResumeVersion, a.resume_version_id) if a.resume_version_id else None
        res = db.get(Resume, a.resume_id) if a.resume_id else None
        user_skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=a.user_id).all() if us.skill]

        if rv and rv.content_markdown:
            resume_text = rv.content_markdown
        elif res and res.raw_text:
            resume_text = res.raw_text
        else:
            prof = (a.application_snapshot or {}).get("professional") or {}
            resume_text = " ".join(str(v) for v in prof.values() if v)

        match = calculate_job_match_score(resume_text, job, student=sp, user_skills=user_skills)
        base_score = int(match.get("score", 0))
        matched_kw = list(match.get("matched_keywords") or [])
        missing_kw = list(match.get("missing_keywords") or [])
        eligibility_passed = bool(match.get("eligibility_passed", True))
        eligibility_reasons = list(match.get("eligibility_reasons") or [])

        if custom_keywords:
            hay = f"{resume_text} {' '.join(user_skills)}".lower()
            extra_matched = [k for k in custom_keywords if k.lower() in hay]
            extra_missing = [k for k in custom_keywords if k.lower() not in hay]
            extra_pct = int((len(extra_matched) / len(custom_keywords)) * 100)
            blended_score = int(round(0.65 * base_score + 0.35 * extra_pct))
            for k in extra_matched:
                if k.lower() not in {x.lower() for x in matched_kw}:
                    matched_kw.append(k)
            for k in extra_missing:
                if k.lower() not in {x.lower() for x in missing_kw}:
                    missing_kw.append(k)
        else:
            blended_score = base_score

        qualifies = blended_score >= min_score and eligibility_passed
        updated_status = a.status

        if apply_shortlist and qualifies and a.status in {"submitted", "reviewing", "under_review"}:
            prev = a.status
            a.status = "shortlisted"
            updated_status = "shortlisted"
            newly_shortlisted += 1
            note = f"AI-assisted ATS shortlist (score {blended_score}/100, threshold {min_score}/100). Confirmed by recruiter."
            db.add(
                ApplicationEvent(
                    application_id=a.id,
                    event_type="stage_updated",
                    previous_status=prev,
                    new_status="shortlisted",
                    actor_user_id=user.id,
                    source="recruiter",
                    note=note,
                )
            )
            db.add(
                Notification(
                    user_id=a.user_id,
                    title="Application Shortlisted",
                    body=f"Your application for {job.title} at {org.name} has been shortlisted for the next stage of review (ATS score: {blended_score}/100).",
                    kind="application",
                    action_url="/dashboard/applications",
                )
            )
            shortlisted_notifications.append((a.id, a.user_id, cand.full_name if cand else "Candidate", blended_score))

        snap_p = (a.application_snapshot or {}).get("personal") or {}
        ranked.append({
            "application_id": a.id,
            "candidate_id": a.user_id,
            "candidate_name": snap_p.get("full_name") or (cand.full_name if cand else "Candidate"),
            "candidate_email": snap_p.get("email") or (cand.email if cand else ""),
            "status": updated_status,
            "ats_score": blended_score,
            "stored_ats_score": rv.ats_score if rv else None,
            "eligibility_passed": eligibility_passed,
            "eligibility_reasons": eligibility_reasons,
            "matched_keywords": matched_kw[:12],
            "missing_keywords": missing_kw[:10],
            "qualifies": qualifies,
            "recommended_action": "Shortlist" if qualifies else "Human Review",
            "fairness_note": "Advisory ATS/keyword match only — human recruiter decides final shortlisting and rejections.",
        })

    if apply_shortlist and newly_shortlisted > 0:
        db.commit()
        for app_id, uid, full_name, score_val in shortlisted_notifications:
            cand = db.get(Profile, uid)
            if email_configured() and cand and cand.email:
                subj, html, text = application_status_email(
                    full_name,
                    job.title,
                    org.name,
                    "shortlisted",
                    settings.primary_web_origin,
                    reply_message=f"We are pleased to inform you that your application for {job.title} has been shortlisted for the next stage of our selection process.",
                )
                send_transactional_email(
                    cand.email,
                    subj,
                    html,
                    text,
                    db=db,
                    user_id=uid,
                    category="application_update",
                    idempotency_key=f"ai-shortlist-{app_id}-{secrets.token_hex(3)}",
                    background=True,
                )
            realtime_hub.emit(
                f"user:{uid}",
                "application.updated",
                {"id": app_id, "status": "shortlisted", "ats_score": score_val},
            )
        realtime_hub.emit(f"org:{org.id}", "application.updated", {"job_id": job.id, "shortlisted_count": newly_shortlisted})

    ranked.sort(key=lambda x: (x["qualifies"], x["ats_score"]), reverse=True)
    return {
        "job_id": job.id,
        "job_title": job.title,
        "min_ats_score": min_score,
        "keywords_used": custom_keywords or [s.skill_name for s in job.skills],
        "total_applicants": len(ranked),
        "qualifying_count": sum(1 for r in ranked if r["qualifies"]),
        "newly_shortlisted": newly_shortlisted,
        "apply_shortlist": apply_shortlist,
        "candidates": ranked,
    }


ALLOWED_OPPORTUNITY_CATEGORIES = {"internship", "hackathon", "fellowship", "scholarship"}
ALLOWED_OPPORTUNITY_MODES = {"online", "offline", "hybrid"}


def _serialize_recruiter_opportunity(o: Opportunity, applicants_count: int = 0) -> dict:
    return {
        "id": o.id,
        "organization_id": o.organization_id,
        "title": o.title,
        "slug": o.slug,
        "category": o.category,
        "organizer": o.organizer,
        "mode": o.mode,
        "location": o.location,
        "deadline_at": o.deadline_at.isoformat() if o.deadline_at else None,
        "description": o.description,
        "apply_url": o.apply_url,
        "published": bool(o.published),
        "applicants_count": applicants_count,
        "created_at": o.created_at.isoformat() if o.created_at else None,
    }


def _validate_opportunity_url(url: str | None) -> str | None:
    clean = (url or "").strip()
    if not clean:
        return None
    if not re.match(r"^https?://", clean, re.IGNORECASE):
        raise HTTPException(422, "Application URL must start with http:// or https://.")
    return clean


@router.get("/opportunities")
def list_recruiter_opportunities(
    user: Profile = Depends(require_roles("recruiter", "employer_admin", allow_pending=True)),
    db: Session = Depends(get_db),
):
    org, is_verified = get_member_org(user, db, "employer")
    if not org:
        return []
    rows = (
        db.query(Opportunity)
        .filter_by(organization_id=org.id)
        .order_by(Opportunity.created_at.desc())
        .all()
    )
    counts: dict[str, int] = {}
    if rows:
        opp_ids = [o.id for o in rows]
        for oa in db.query(OpportunityApplication).filter(OpportunityApplication.opportunity_id.in_(opp_ids)).all():
            counts[oa.opportunity_id] = counts.get(oa.opportunity_id, 0) + 1
    return [_serialize_recruiter_opportunity(o, counts.get(o.id, 0)) for o in rows]


@router.post("/opportunities", status_code=201)
def create_recruiter_opportunity(
    payload: dict,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    title = str(payload.get("title") or "").strip()
    description = str(payload.get("description") or "").strip()
    category = str(payload.get("category") or "").strip().lower()
    mode = str(payload.get("mode") or "online").strip().lower()
    organizer = str(payload.get("organizer") or org.name).strip() or org.name
    location = str(payload.get("location") or "").strip() or None
    apply_url = _validate_opportunity_url(payload.get("apply_url"))
    published = bool(payload.get("published", True))

    if len(title) < 3:
        raise HTTPException(422, "Title must be at least 3 characters.")
    if len(description) < 15:
        raise HTTPException(422, "Description must be at least 15 characters.")
    if category not in ALLOWED_OPPORTUNITY_CATEGORIES:
        raise HTTPException(422, "Category must be internship, hackathon, fellowship, or scholarship.")
    if mode not in ALLOWED_OPPORTUNITY_MODES:
        raise HTTPException(422, "Mode must be online, offline, or hybrid.")

    deadline_dt = None
    raw_deadline = str(payload.get("deadline_at") or "").strip()
    if raw_deadline:
        try:
            deadline_dt = datetime.fromisoformat(raw_deadline.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(422, "Invalid deadline date format.") from exc

    slug_base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:180] or category
    slug = f"{slug_base}-{secrets.token_hex(4)}"

    opp = Opportunity(
        organization_id=org.id,
        created_by=user.id,
        title=title,
        slug=slug,
        category=category,
        organizer=organizer,
        mode=mode,
        location=location,
        deadline_at=deadline_dt,
        description=description,
        apply_url=apply_url,
        published=published,
    )
    db.add(opp)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="recruiter_opportunity_created",
            resource_type="opportunity",
            resource_id=opp.id,
            detail={"category": category, "title": title, "published": published},
        )
    )
    db.commit()
    db.refresh(opp)

    if opp.published:
        realtime_hub.emit(
            "public:marketplace",
            "opportunity.published",
            {"id": opp.id, "slug": opp.slug, "category": opp.category, "title": opp.title},
        )
    return _serialize_recruiter_opportunity(opp)


@router.patch("/opportunities/{opportunity_id}")
def update_recruiter_opportunity(
    opportunity_id: str,
    payload: dict,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    opp = db.get(Opportunity, opportunity_id)
    if not opp or opp.organization_id != org.id:
        raise HTTPException(404, "Opportunity not found in your organization.")

    if "title" in payload:
        t = str(payload["title"] or "").strip()
        if len(t) < 3:
            raise HTTPException(422, "Title must be at least 3 characters.")
        opp.title = t
    if "description" in payload:
        d = str(payload["description"] or "").strip()
        if len(d) < 15:
            raise HTTPException(422, "Description must be at least 15 characters.")
        opp.description = d
    if "category" in payload:
        c = str(payload["category"] or "").strip().lower()
        if c not in ALLOWED_OPPORTUNITY_CATEGORIES:
            raise HTTPException(422, "Category must be internship, hackathon, fellowship, or scholarship.")
        opp.category = c
    if "mode" in payload:
        m = str(payload["mode"] or "").strip().lower()
        if m not in ALLOWED_OPPORTUNITY_MODES:
            raise HTTPException(422, "Mode must be online, offline, or hybrid.")
        opp.mode = m
    if "organizer" in payload:
        opp.organizer = str(payload["organizer"] or "").strip() or org.name
    if "location" in payload:
        opp.location = str(payload["location"] or "").strip() or None
    if "apply_url" in payload:
        opp.apply_url = _validate_opportunity_url(payload["apply_url"])
    if "deadline_at" in payload:
        raw_d = str(payload["deadline_at"] or "").strip()
        if not raw_d:
            opp.deadline_at = None
        else:
            try:
                opp.deadline_at = datetime.fromisoformat(raw_d.replace("Z", "+00:00"))
            except ValueError as exc:
                raise HTTPException(422, "Invalid deadline date format.") from exc
    if "published" in payload:
        opp.published = bool(payload["published"])

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="recruiter_opportunity_updated",
            resource_type="opportunity",
            resource_id=opp.id,
            detail={"published": opp.published},
        )
    )
    db.commit()
    db.refresh(opp)

    realtime_hub.emit(
        "public:marketplace",
        "opportunity.published",
        {"id": opp.id, "slug": opp.slug, "category": opp.category, "published": opp.published},
    )
    app_count = db.query(OpportunityApplication).filter_by(opportunity_id=opp.id).count()
    return _serialize_recruiter_opportunity(opp, app_count)


@router.delete("/opportunities/{opportunity_id}")
def delete_recruiter_opportunity(
    opportunity_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    opp = db.get(Opportunity, opportunity_id)
    if not opp or opp.organization_id != org.id:
        raise HTTPException(404, "Opportunity not found in your organization.")
    db.query(OpportunityApplication).filter_by(opportunity_id=opp.id).delete()
    db.delete(opp)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="recruiter_opportunity_deleted",
            resource_type="opportunity",
            resource_id=opportunity_id,
        )
    )
    db.commit()
    realtime_hub.emit("public:marketplace", "opportunity.published", {"id": opportunity_id, "deleted": True})
    return {"deleted": True, "id": opportunity_id}


@router.get("/opportunities/{opportunity_id}/applicants")
def list_opportunity_applicants(
    opportunity_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    from app.models.entities import Resume
    org = require_verified_org(user, db, "employer")
    opp = db.get(Opportunity, opportunity_id)
    if not opp or opp.organization_id != org.id:
        raise HTTPException(404, "Opportunity not found in your organization.")
    rows = (
        db.query(OpportunityApplication)
        .filter_by(opportunity_id=opp.id)
        .order_by(OpportunityApplication.created_at.desc())
        .all()
    )
    out = []
    for a in rows:
        res = db.get(Resume, a.resume_id) if a.resume_id else None
        out.append({
            "id": a.id,
            "opportunity_id": a.opportunity_id,
            "opportunity_title": opp.title,
            "opportunity_category": opp.category,
            "user_id": a.user_id,
            "full_name": a.full_name,
            "email": a.email,
            "phone": a.phone,
            "college_or_company": a.college_or_company,
            "portfolio_url": a.portfolio_url,
            "motivation": a.motivation,
            "resume_id": a.resume_id,
            "resume_file_name": res.file_name if res else None,
            "status": a.status,
            "recruiter_note": a.recruiter_note,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        })
    return out


@router.patch("/opportunity-applications/{app_id}/stage")
def update_opportunity_application_stage(
    app_id: str,
    payload: dict,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    org = require_verified_org(user, db, "employer")
    oa = db.get(OpportunityApplication, app_id)
    if not oa or oa.organization_id != org.id:
        raise HTTPException(404, "Program application not found in your organization.")
    if oa.status == "withdrawn":
        raise HTTPException(409, "Cannot update stage for a withdrawn program application.")
    new_status = str(payload.get("status") or "").strip().lower()
    if new_status not in {"submitted", "under_review", "shortlisted", "selected", "rejected"}:
        raise HTTPException(422, f"Invalid status '{new_status}'.")
    note = str(payload.get("note") or "").strip() or None
    oa.status = new_status
    oa.recruiter_note = note
    opp = db.get(Opportunity, oa.opportunity_id)
    opp_title = opp.title if opp else "Program"
    db.add(
        Notification(
            user_id=oa.user_id,
            title=f"Program Update: {opp_title}",
            body=f"Status: {new_status.replace('_', ' ').title()}{f' — {note}' if note else ''}",
            kind="application",
            action_url="/dashboard/applications",
        )
    )
    db.commit()

    if email_configured() and oa.email:
        subj, html, text = application_status_email(
            oa.full_name,
            opp_title,
            org.name,
            new_status,
            settings.primary_web_origin,
            reply_message=note or "",
        )
        send_transactional_email(
            oa.email,
            subj,
            html,
            text,
            db=db,
            user_id=oa.user_id,
            category="application_update",
            idempotency_key=f"opp-stage-{oa.id}-{new_status}-{secrets.token_hex(3)}",
            background=True,
        )

    realtime_hub.emit(
        f"user:{oa.user_id}",
        "opportunity.application_updated",
        {"id": oa.id, "opportunity_id": oa.opportunity_id, "status": new_status, "note": note},
    )
    return {"id": oa.id, "status": oa.status, "recruiter_note": oa.recruiter_note}


@router.get("/opportunity-applications/{app_id}/resume/download")
def download_opportunity_applicant_resume(
    app_id: str,
    user: Profile = Depends(require_roles("recruiter", "employer_admin")),
    db: Session = Depends(get_db),
):
    from app.models.entities import Resume
    from app.integrations.supabase_client import get_supabase_admin
    org = require_verified_org(user, db, "employer")
    oa = db.get(OpportunityApplication, app_id)
    if not oa or oa.organization_id != org.id:
        raise HTTPException(404, "Program application not found in your organization.")
    if not oa.resume_id:
        raise HTTPException(404, "No resume attached to this program application.")
    resume = db.get(Resume, oa.resume_id)
    if not resume:
        raise HTTPException(404, "Attached resume file is no longer available.")
    if resume.storage_path.startswith("supabase://"):
        _, rest = resume.storage_path.split("supabase://", 1)
        bucket, obj_key = rest.split("/", 1)
        client = get_supabase_admin()
        if client:
            raw = client.storage.from_(bucket).download(obj_key)
            return Response(
                content=raw,
                media_type=resume.file_type or "application/pdf",
                headers={"Content-Disposition": f'attachment; filename="{resume.file_name}"'},
            )
    p = Path(resume.storage_path)
    if p.exists():
        return Response(
            content=p.read_bytes(),
            media_type=resume.file_type or "application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{resume.file_name}"'},
        )
    return PlainTextResponse(
        resume.raw_text or resume.title,
        headers={"Content-Disposition": f'attachment; filename="{resume.file_name}.txt"'},
    )
