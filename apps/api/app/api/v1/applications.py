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
    Notification,
    Organization,
    OrganizationMember,
    Profile,
    RecruiterInterview,
    ResumeVersion,
)
from app.integrations.email import email_configured, send_transactional_email
from app.integrations.email_templates import application_confirmation_email, new_applicant_alert_email
from app.schemas.payloads import ApplyRequest
from app.services.realtime import realtime_hub

logger = logging.getLogger("mastry.applications")

router = APIRouter(prefix="/applications", tags=["applications"])


def serialize_application(app: Application, db: Session) -> dict:
    job = db.get(Job, app.job_id)
    org = db.get(Organization, app.organization_id)
    rv = db.get(ResumeVersion, app.resume_version_id) if app.resume_version_id else None
    events = db.query(ApplicationEvent).filter_by(application_id=app.id).order_by(ApplicationEvent.created_at.asc()).all()
    answers = db.query(ApplicationAnswer).filter_by(application_id=app.id).all()
    interviews = db.query(RecruiterInterview).filter_by(application_id=app.id).order_by(RecruiterInterview.scheduled_at.asc()).all()
    return {
        "id": app.id,
        "job_id": app.job_id,
        "job_title": job.title if job else "Role",
        "job_slug": job.slug if job else None,
        "company_name": org.name if org else "Company",
        "status": app.status,
        "source": app.source,
        "submission_channel": app.submission_channel,
        "resume_version_id": app.resume_version_id,
        "resume_title": rv.title if rv else None,
        "ats_score": rv.ats_score if rv else None,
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
        "answers": [{"question": a.question_text, "answer": a.answer_text} for a in answers],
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


@router.get("")
def my_applications(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(Application).filter_by(user_id=user.id).order_by(Application.created_at.desc()).all()
    return [serialize_application(a, db) for a in rows]


@router.get("/{application_id}")
def get_application(application_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.get(Application, application_id)
    if not app_row or app_row.user_id != user.id:
        raise HTTPException(404, "Application not found.")
    events = db.query(ApplicationEvent).filter_by(application_id=app_row.id).order_by(ApplicationEvent.created_at.asc()).all()
    data = serialize_application(app_row, db)
    data["events"] = [
        {"id": e.id, "event_type": e.event_type, "previous_status": e.previous_status, "new_status": e.new_status, "source": e.source, "note": e.note, "created_at": e.created_at.isoformat()}
        for e in events
    ]
    return data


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

    if db.query(Application).filter_by(user_id=user.id, job_id=job_id).first():
        raise HTTPException(409, "You have already applied to this job.")

    idem = idempotency_key or str(uuid.uuid4())
    existing_idem = db.query(Application).filter_by(idempotency_key=idem).first()
    if existing_idem:
        return serialize_application(existing_idem, db)

    if payload.resume_version_id:
        rv = db.get(ResumeVersion, payload.resume_version_id)
        if not rv or rv.user_id != user.id:
            raise HTTPException(400, "Invalid resume version.")
        rv.approved_by_student = True
        rv.status = "approved"
    elif payload.resume_id:
        from app.models.entities import Resume
        from app.services.ats import calculate_job_match_score
        r = db.get(Resume, payload.resume_id)
        if not r or r.user_id != user.id:
            raise HTTPException(400, "Invalid resume selected.")
        score = calculate_job_match_score(r.raw_text or "", job).get("score", 0)
        rv = ResumeVersion(
            user_id=user.id,
            resume_id=r.id,
            job_id=job.id,
            title=f"{r.title} (Submitted for {job.title})",
            content_markdown=r.raw_text or r.title,
            ats_score=score,
            status="approved",
            approved_by_student=True,
        )
        db.add(rv)
        db.flush()
        payload.resume_version_id = rv.id

    now = datetime.now(timezone.utc)
    app_row = Application(
        user_id=user.id,
        job_id=job.id,
        organization_id=job.organization_id,
        resume_version_id=payload.resume_version_id,
        source="native",
        submission_channel=job.application_channel,
        idempotency_key=idem,
        status="submitted",
        submitted_at=now,
    )
    db.add(app_row)
    db.flush()

    for q, a in payload.answers.items():
        db.add(ApplicationAnswer(application_id=app_row.id, question_text=q, answer_text=a))
    db.add(ApplicationConsent(application_id=app_row.id, user_id=user.id, consented=True, consent_text="Candidate confirmed native MAstry application submission."))
    db.add(ApplicationEvent(application_id=app_row.id, event_type="application_submitted", new_status="submitted", actor_user_id=user.id, source="native", note="Submitted via MAstry."))
    db.add(Notification(user_id=user.id, title="Application submitted", body=f"Your application for {job.title} was submitted.", kind="application", action_url=f"/dashboard/applications/{app_row.id}"))
    for member in db.query(OrganizationMember).filter_by(organization_id=job.organization_id, status="active").all():
        if member.user_id != user.id:
            db.add(Notification(user_id=member.user_id, title="New application received", body=f"{user.full_name} applied for {job.title}.", kind="application", action_url=f"/recruiter/jobs/{job.id}/applicants"))
    db.commit()
    _notify_application_emails(db, app_row, job, user)
    serialized = serialize_application(app_row, db)
    realtime_hub.emit(f"user:{user.id}", "application.created", serialized)
    realtime_hub.emit(
        f"org:{job.organization_id}",
        "applicant.received",
        {"application_id": app_row.id, "job_id": job.id, "job_title": job.title, "candidate_name": user.full_name},
    )
    return serialized


def _notify_application_emails(db: Session, app_row: Application, job: Job, candidate: Profile) -> None:
    """Best-effort transactional emails: confirm to the student, alert the employer side."""
    if not email_configured():
        return
    try:
        org = db.get(Organization, app_row.organization_id)
        org_name = org.name if org else "the employer"
        applicants_url = f"{settings.web_origin}/recruiter/jobs/{job.id}/applicants"

        # Confirmation to the student
        subj, html, text = application_confirmation_email(candidate.full_name, job.title, org_name, settings.web_origin)
        send_transactional_email(
            candidate.email, subj, html, text,
            db=db, user_id=candidate.id, category="application",
            idempotency_key=f"app-confirm-{app_row.id}", background=True,
        )

        # Alert the employer: org official email + job creator + org members
        recipients: set[str] = set()
        if org and org.official_email:
            recipients.add(org.official_email.strip().lower())
        creator = db.get(Profile, job.created_by)
        if creator and creator.email:
            recipients.add(creator.email.strip().lower())
        member_ids = [m.user_id for m in db.query(OrganizationMember).filter_by(organization_id=app_row.organization_id, status="active").all()]
        member_emails = {p.id: p.email for p in db.query(Profile).filter(Profile.id.in_(member_ids)).all()} if member_ids else {}
        for uid_, email_ in member_emails.items():
            if uid_ != candidate.id and email_:
                recipients.add(email_.strip().lower())
        recipients.discard(candidate.email.strip().lower())

        if recipients:
            subj, html, text = new_applicant_alert_email(org_name, candidate.full_name, candidate.email, job.title, applicants_url)
            for addr in recipients:
                # find owning user_id for preference checks (members only; org official email is essential)
                owner_id = next((uid_ for uid_, em in member_emails.items() if em and em.strip().lower() == addr), None)
                send_transactional_email(
                    addr, subj, html, text,
                    db=db, user_id=owner_id, category="candidate_application",
                    idempotency_key=f"app-alert-{app_row.id}-{addr}", background=True,
                )
        db.commit()
    except Exception:
        logger.exception("Failed to send application notification emails")


@router.post("/{application_id}/withdraw")
def withdraw_application(application_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    app_row = db.get(Application, application_id)
    if not app_row or app_row.user_id != user.id:
        raise HTTPException(404, "Application not found.")
    prev = app_row.status
    app_row.status = "withdrawn"
    db.add(ApplicationEvent(application_id=app_row.id, event_type="application_withdrawn", previous_status=prev, new_status="withdrawn", actor_user_id=user.id, source="candidate", note="Withdrawn by student."))
    db.commit()
    serialized = serialize_application(app_row, db)
    realtime_hub.emit(f"user:{user.id}", "application.updated", serialized)
    realtime_hub.emit(f"org:{app_row.organization_id}", "application.updated", {"application_id": app_row.id, "status": "withdrawn"})
    return serialized
