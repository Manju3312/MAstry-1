from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.models.entities import (
    Application,
    ApplicationAnswer,
    ApplicationConsent,
    ApplicationEvent,
    Job,
    JobApplicationQuestion,
    Notification,
    Organization,
    OrganizationMember,
    Profile,
    RecruiterInterview,
    Resume,
    ResumeVersion,
    StudentProfile,
)
from app.integrations.email import email_configured, send_transactional_email
from app.integrations.email_templates import application_confirmation_email, new_applicant_alert_email
from app.schemas.payloads import ApplyRequest
from app.services.application_requirements import (
    build_student_prefill,
    normalize_application_requirements,
    serialize_custom_question,
    validate_and_build_application,
)
from app.services.realtime import realtime_hub

logger = logging.getLogger("mastry.applications")

router = APIRouter(prefix="/applications", tags=["applications"])


def serialize_application(app: Application, db: Session) -> dict:
    job = db.get(Job, app.job_id)
    org = db.get(Organization, app.organization_id)
    rv = db.get(ResumeVersion, app.resume_version_id) if app.resume_version_id else None
    direct_res = db.get(Resume, app.resume_id) if app.resume_id else None
    events = db.query(ApplicationEvent).filter_by(application_id=app.id).order_by(ApplicationEvent.created_at.asc()).all()
    answers = db.query(ApplicationAnswer).filter_by(application_id=app.id).all()
    interviews = db.query(RecruiterInterview).filter_by(application_id=app.id).order_by(RecruiterInterview.scheduled_at.asc()).all()
    return {
        "id": app.id,
        "job_id": app.job_id,
        "job_title": job.title if job else "Unknown Role",
        "job_slug": job.slug if job else None,
        "company_name": org.name if org else "Unknown Company",
        "status": app.status,
        "source": app.source,
        "submission_channel": app.submission_channel,
        "resume_id": app.resume_id,
        "resume_file_name": direct_res.file_name if direct_res else None,
        "resume_version_id": app.resume_version_id,
        "resume_title": rv.title if rv else (direct_res.title if direct_res else None),
        "ats_score": rv.ats_score if rv else None,
        "application_snapshot": app.application_snapshot or {},
        "submitted_at": app.submitted_at.isoformat() if app.submitted_at else None,
        "created_at": app.created_at.isoformat(),
        "events": [
            {
                "id": e.id,
                "event_type": e.event_type,
                "previous_status": e.previous_status,
                "new_status": e.new_status,
                "source": e.source,
                "note": e.note,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ],
        "answers": [
            {
                "question_id": a.question_id,
                "question": a.question_text_snapshot or a.question_text,
                "answer": a.answer_text,
                "answer_json": a.answer_json,
            }
            for a in answers
        ],
        "interviews": [
            {
                "id": iv.id,
                "title": iv.title,
                "scheduled_at": iv.scheduled_at.isoformat(),
                "meeting_link": iv.meeting_link,
                "status": iv.status,
            }
            for iv in interviews
        ],
    }


def _get_job_questions(job: Job, db: Session) -> list[JobApplicationQuestion]:
    rows = (
        db.query(JobApplicationQuestion)
        .filter_by(job_id=job.id)
        .order_by(JobApplicationQuestion.display_order.asc(), JobApplicationQuestion.created_at.asc())
        .all()
    )
    return rows


def _sync_permitted_profile_fields(user: Profile, db: Session, snapshot: dict) -> None:
    """Optionally update student's permitted MHAstry profile fields without forcing overwrite of ownership."""
    personal = snapshot.get("personal") or {}
    edu = snapshot.get("education") or {}
    if personal.get("full_name"):
        user.full_name = str(personal["full_name"]).strip()
    if personal.get("phone"):
        user.phone = str(personal["phone"]).strip()
    sp = db.get(StudentProfile, user.id)
    if not sp:
        sp = StudentProfile(user_id=user.id)
        db.add(sp)
    links = dict(sp.social_links or {})
    for src_key, link_key in (("linkedin_url", "linkedin"), ("github_url", "github"), ("portfolio_url", "portfolio")):
        val = (personal.get(src_key) or "").strip()
        if val:
            links[link_key] = val
    sp.social_links = links
    if edu.get("college_name"):
        sp.college_name = str(edu["college_name"]).strip()
    if edu.get("degree"):
        sp.degree = str(edu["degree"]).strip()
    if edu.get("branch"):
        sp.branch = str(edu["branch"]).strip()
    if edu.get("current_year"):
        sp.current_year = str(edu["current_year"]).strip()
    if edu.get("current_semester"):
        sp.current_semester = str(edu["current_semester"]).strip()
    if edu.get("graduation_year"):
        try:
            sp.graduation_year = int(str(edu["graduation_year"]).strip())
        except ValueError:
            pass
    if edu.get("cgpa"):
        try:
            sp.cgpa = float(str(edu["cgpa"]).strip().rstrip("%"))
        except ValueError:
            pass
    if edu.get("backlogs") in {"yes", "no"}:
        sp.has_backlogs = edu["backlogs"] == "yes"


@router.get("/jobs/{job_id}/form")
def get_job_application_form(
    job_id: str,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Fetch complete Apply Now bootstrap: job requirements, custom questions, prefilled student profile & resumes."""
    job = db.get(Job, job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified published job not found.")
    org = db.get(Organization, job.organization_id)
    reqs = normalize_application_requirements(job.application_requirements)
    custom_qs = _get_job_questions(job, db)
    prefill = build_student_prefill(user, db)
    existing = db.query(Application).filter_by(user_id=user.id, job_id=job.id).first()
    already_applied = bool(existing and existing.status != "draft")
    draft = serialize_application(existing, db) if existing and existing.status == "draft" else None

    return {
        "job": {
            "id": job.id,
            "title": job.title,
            "slug": job.slug,
            "company_name": org.name if org else "Company",
            "employment_type": job.employment_type,
            "work_mode": job.work_mode,
            "city": job.city,
            "deadline_at": job.deadline_at.isoformat() if job.deadline_at else None,
        },
        "application_requirements": reqs,
        "custom_questions": [serialize_custom_question(q) for q in custom_qs],
        "prefill": prefill,
        "already_applied": already_applied,
        "existing_application_id": existing.id if already_applied and existing else None,
        "existing_status": existing.status if already_applied and existing else None,
        "draft": draft,
    }


@router.put("/jobs/{job_id}/draft")
def save_application_draft(
    job_id: str,
    payload: ApplyRequest,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Save or update a student's application draft without notifying the recruiter."""
    job = db.get(Job, job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified published job not found.")
    existing = db.query(Application).filter_by(user_id=user.id, job_id=job.id).first()
    if existing and existing.status != "draft":
        raise HTTPException(409, "You have already submitted an application for this job.")

    reqs = normalize_application_requirements(job.application_requirements)
    custom_qs = _get_job_questions(job, db)
    q_in = [q.model_dump() for q in payload.question_answers]
    snapshot, structured_answers = validate_and_build_application(
        job=job,
        reqs=reqs,
        custom_questions=custom_qs,
        personal_in=payload.personal or {"full_name": user.full_name, "email": user.email, "phone": user.phone or ""},
        education_in=payload.education,
        professional_in=payload.professional,
        question_answers_in=q_in,
        legacy_answers_in=payload.answers,
        resume_selected=bool(payload.resume_id or payload.resume_version_id),
        strict=False,
    )

    if payload.resume_id:
        r = db.get(Resume, payload.resume_id)
        if not r or r.user_id != user.id:
            raise HTTPException(400, "Invalid resume selected.")

    if existing:
        app_row = existing
        app_row.resume_id = payload.resume_id or app_row.resume_id
        app_row.resume_version_id = payload.resume_version_id or app_row.resume_version_id
        app_row.application_snapshot = snapshot
        db.query(ApplicationAnswer).filter_by(application_id=app_row.id).delete()
    else:
        app_row = Application(
            user_id=user.id,
            job_id=job.id,
            organization_id=job.organization_id,
            resume_id=payload.resume_id,
            resume_version_id=payload.resume_version_id,
            application_snapshot=snapshot,
            source="native",
            submission_channel=job.application_channel,
            idempotency_key=f"draft-{uuid.uuid4()}",
            status="draft",
        )
        db.add(app_row)
        db.flush()

    for ans in structured_answers:
        db.add(
            ApplicationAnswer(
                application_id=app_row.id,
                question_id=ans["question_id"],
                question_text=ans["question_text_snapshot"],
                question_text_snapshot=ans["question_text_snapshot"],
                answer_text=ans["answer_text"],
                answer_json=ans["answer_json"],
            )
        )
    db.commit()
    return serialize_application(app_row, db)


@router.get("")
def my_applications(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(Application).filter_by(user_id=user.id).order_by(Application.created_at.desc()).all()
    return [serialize_application(a, db) for a in rows]


@router.get("/{application_id}")
def get_application(application_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.get(Application, application_id)
    if not app_row or app_row.user_id != user.id:
        raise HTTPException(404, "Application not found.")
    return serialize_application(app_row, db)


@router.post("/jobs/{job_id}/apply", status_code=201)
def apply_to_job(
    job_id: str,
    payload: ApplyRequest,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    if not user.email_verified:
        raise HTTPException(403, "Verify your email before applying.")
    if not payload.consented:
        raise HTTPException(422, "Explicit application consent is required.")

    job = db.get(Job, job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified published job not found.")

    existing = db.query(Application).filter_by(user_id=user.id, job_id=job_id).first()
    if existing and existing.status != "draft":
        raise HTTPException(409, "You have already applied to this job.")

    idem = idempotency_key or str(uuid.uuid4())
    existing_idem = db.query(Application).filter_by(idempotency_key=idem).first()
    if existing_idem:
        if existing_idem.user_id != user.id or existing_idem.job_id != job_id:
            raise HTTPException(409, "Idempotency key is already associated with a different application.")
        if existing_idem.status != "draft":
            return serialize_application(existing_idem, db)

    # Validate selected resume ownership
    selected_resume: Resume | None = None
    if payload.resume_id:
        selected_resume = db.get(Resume, payload.resume_id)
        if not selected_resume or selected_resume.user_id != user.id:
            raise HTTPException(400, "Invalid resume selected.")

    if payload.resume_version_id:
        rv = db.get(ResumeVersion, payload.resume_version_id)
        if not rv or rv.user_id != user.id:
            raise HTTPException(400, "Invalid resume version.")
        rv.approved_by_student = True
        rv.status = "approved"
    elif selected_resume is not None:
        from app.services.ats import calculate_job_match_score
        score = calculate_job_match_score(selected_resume.raw_text or "", job).get("score", 0)
        rv = ResumeVersion(
            user_id=user.id,
            resume_id=selected_resume.id,
            job_id=job.id,
            title=f"{selected_resume.title} (Submitted for {job.title})",
            content_markdown=selected_resume.raw_text or selected_resume.title,
            ats_score=score,
            status="approved",
            approved_by_student=True,
        )
        db.add(rv)
        db.flush()
        payload.resume_version_id = rv.id

    # If the client didn't send structured sections (legacy callers / tests),
    # keep full backwards compatibility while still building a clean snapshot.
    has_structured_sections = bool(payload.personal is not None or payload.education is not None or payload.professional is not None or payload.question_answers)
    reqs = normalize_application_requirements(job.application_requirements)
    custom_qs = _get_job_questions(job, db)
    prefill = build_student_prefill(user, db)
    personal_effective = payload.personal if payload.personal is not None else prefill["personal"]
    edu_effective = payload.education if payload.education is not None else prefill["education"]
    prof_effective = payload.professional if payload.professional is not None else prefill["professional"]

    try:
        snapshot, structured_answers = validate_and_build_application(
            job=job,
            reqs=reqs,
            custom_questions=custom_qs,
            personal_in=personal_effective,
            education_in=edu_effective,
            professional_in=prof_effective,
            question_answers_in=[q.model_dump() for q in payload.question_answers],
            legacy_answers_in=payload.answers,
            resume_selected=bool(selected_resume or payload.resume_version_id),
            strict=has_structured_sections,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc

    now = datetime.now(timezone.utc)
    if existing and existing.status == "draft":
        app_row = existing
        app_row.resume_id = selected_resume.id if selected_resume else app_row.resume_id
        app_row.resume_version_id = payload.resume_version_id or app_row.resume_version_id
        app_row.application_snapshot = snapshot
        app_row.idempotency_key = idem
        app_row.status = "submitted"
        app_row.submitted_at = now
        db.query(ApplicationAnswer).filter_by(application_id=app_row.id).delete()
    else:
        app_row = Application(
            user_id=user.id,
            job_id=job.id,
            organization_id=job.organization_id,
            resume_id=selected_resume.id if selected_resume else None,
            resume_version_id=payload.resume_version_id,
            application_snapshot=snapshot,
            source="native",
            submission_channel=job.application_channel,
            idempotency_key=idem,
            status="submitted",
            submitted_at=now,
        )
        db.add(app_row)
        db.flush()

    for ans in structured_answers:
        db.add(
            ApplicationAnswer(
                application_id=app_row.id,
                question_id=ans["question_id"],
                question_text=ans["question_text_snapshot"],
                question_text_snapshot=ans["question_text_snapshot"],
                answer_text=ans["answer_text"],
                answer_json=ans["answer_json"],
            )
        )

    if payload.save_to_profile:
        _sync_permitted_profile_fields(user, db, snapshot)

    db.add(ApplicationConsent(application_id=app_row.id, user_id=user.id, consented=True, consent_text="Candidate confirmed native MHAstry application submission."))
    db.add(ApplicationEvent(application_id=app_row.id, event_type="application_submitted", new_status="submitted", actor_user_id=user.id, source="native", note="Submitted via MHAstry."))
    db.add(Notification(user_id=user.id, title="Application submitted", body=f"Your application for {job.title} was submitted.", kind="application", action_url="/dashboard/applications"))
    for member in db.query(OrganizationMember).filter_by(organization_id=job.organization_id, status="active").all():
        if member.user_id != user.id:
            db.add(Notification(user_id=member.user_id, title="New application received", body=f"{snapshot['personal']['full_name'] or user.full_name} applied for {job.title}.", kind="application", action_url="/recruiter/applicants"))
    db.commit()
    _notify_application_emails(db, app_row, job, user)
    serialized = serialize_application(app_row, db)
    realtime_hub.emit(f"user:{user.id}", "application.created", serialized)
    realtime_hub.emit(
        f"org:{job.organization_id}",
        "applicant.received",
        {"application_id": app_row.id, "job_id": job.id, "job_title": job.title, "candidate_name": snapshot["personal"]["full_name"] or user.full_name},
    )
    return serialized


def notify_application_emails(db: Session, app_row: Application, job: Job, candidate: Profile) -> None:
    """Strictly scoped transactional emails:
    - Candidate confirmation goes ONLY to the applying candidate's verified account email.
    - Recruiter alert goes ONLY to the recruiter who posted that job in that company
      (falling back to that company's official_email only if the job has no active creator).
    """
    if not email_configured():
        return
    try:
        org = db.get(Organization, app_row.organization_id)
        org_name = org.name if org else "the employer"
        base_origin = settings.primary_web_origin
        applicants_url = f"{base_origin}/recruiter"
        snapshot_personal = (app_row.application_snapshot or {}).get("personal") or {}
        display_name = (snapshot_personal.get("full_name") or candidate.full_name or "Candidate").strip()
        submitted_label = (
            app_row.submitted_at.strftime("%d %b %Y, %H:%M UTC")
            if app_row.submitted_at
            else datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
        )

        # 1. Candidate confirmation -> ONLY that single applying candidate
        candidate_email = (candidate.email or "").strip().lower()
        if not candidate_email:
            form_email = str(snapshot_personal.get("email") or "").strip().lower()
            if "@" in form_email:
                candidate_email = form_email

        if candidate_email:
            subj, html, text = application_confirmation_email(
                display_name,
                job.title,
                org_name,
                base_origin,
                location=job.city or "",
                work_mode=job.work_mode or "",
                application_id=app_row.id,
                submitted_at=submitted_label,
            )
            send_transactional_email(
                candidate_email,
                subj,
                html,
                text,
                db=db,
                user_id=candidate.id,
                category="application",
                idempotency_key=f"app-confirm-{app_row.id}",
                background=True,
            )

        # 2. Recruiter alert -> ONLY the recruiter who posted THIS job in THIS company
        recruiter_email: str | None = None
        recruiter_user_id: str | None = None

        if job.created_by and job.created_by != candidate.id:
            creator = db.get(Profile, job.created_by)
            creator_member = (
                db.query(OrganizationMember)
                .filter_by(
                    organization_id=job.organization_id,
                    user_id=job.created_by,
                    status="active",
                )
                .first()
            )
            if creator and creator.email and creator_member:
                addr = creator.email.strip().lower()
                if addr != candidate_email:
                    recruiter_email = addr
                    recruiter_user_id = creator.id

        # Fallback ONLY to that exact company's official_email if no active job-posting recruiter exists
        if not recruiter_email and org and org.official_email:
            addr = org.official_email.strip().lower()
            if addr and addr != candidate_email:
                recruiter_email = addr

        if recruiter_email:
            subj, html, text = new_applicant_alert_email(
                org_name, display_name, candidate_email, job.title, applicants_url
            )
            send_transactional_email(
                recruiter_email,
                subj,
                html,
                text,
                db=db,
                user_id=recruiter_user_id,
                category="candidate_application",
                idempotency_key=f"app-alert-{app_row.id}-{recruiter_email}",
                background=True,
            )
        db.commit()
    except Exception:
        logger.exception("Failed to send application notification emails")


_notify_application_emails = notify_application_emails


@router.post("/{application_id}/withdraw")
def withdraw_application(application_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    app_row = db.get(Application, application_id)
    if not app_row or app_row.user_id != user.id:
        raise HTTPException(404, "Application not found.")
    if app_row.status in {"withdrawn", "rejected", "selected"}:
        raise HTTPException(409, f"Cannot withdraw an application that is already {app_row.status}.")
    prev = app_row.status
    app_row.status = "withdrawn"
    db.add(ApplicationEvent(application_id=app_row.id, event_type="application_withdrawn", previous_status=prev, new_status="withdrawn", actor_user_id=user.id, source="candidate", note="Withdrawn by student."))
    db.commit()
    serialized = serialize_application(app_row, db)
    realtime_hub.emit(f"user:{user.id}", "application.updated", serialized)
    realtime_hub.emit(f"org:{app_row.organization_id}", "application.updated", {"application_id": app_row.id, "status": "withdrawn"})
    return serialized
