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
    ResumeVersion,
)
from app.integrations.email import email_configured, send_transactional_email
from app.schemas.payloads import ApplyRequest

logger = logging.getLogger("mastry.applications")

router = APIRouter(prefix="/applications", tags=["applications"])


def serialize_application(app: Application, db: Session) -> dict:
    job = db.get(Job, app.job_id)
    org = db.get(Organization, app.organization_id)
    rv = db.get(ResumeVersion, app.resume_version_id) if app.resume_version_id else None
    return {
        "id": app.id,
        "job_id": app.job_id,
        "job_title": job.title if job else "Role",
        "company_name": org.name if org else "Company",
        "status": app.status,
        "source": app.source,
        "submission_channel": app.submission_channel,
        "resume_version_id": app.resume_version_id,
        "resume_title": rv.title if rv else None,
        "submitted_at": app.submitted_at.isoformat() if app.submitted_at else None,
        "created_at": app.created_at.isoformat(),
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
    return serialize_application(app_row, db)


def _notify_application_emails(db: Session, app_row: Application, job: Job, candidate: Profile) -> None:
    """Best-effort transactional emails: confirm to the student, alert the employer side."""
    if not email_configured():
        return
    try:
        org = db.get(Organization, app_row.organization_id)
        org_name = org.name if org else "the employer"
        applicants_url = f"{settings.web_origin}/recruiter/jobs/{job.id}/applicants"

        # Confirmation to the student
        send_transactional_email(
            candidate.email,
            f"Application submitted: {job.title} at {org_name}",
            f"<p>Hi {candidate.full_name},</p><p>Your application for <b>{job.title}</b> at <b>{org_name}</b> was submitted successfully on MAstry. You can track its status from your dashboard.</p><p><a href=\"{settings.web_origin}/dashboard/applications\">View my applications</a></p>",
            f"Hi {candidate.full_name},\n\nYour application for {job.title} at {org_name} was submitted successfully on MAstry.\n\nView your applications: {settings.web_origin}/dashboard/applications",
        )

        # Alert the employer: org official email + job creator + org members
        recipients: set[str] = set()
        if org and org.official_email:
            recipients.add(org.official_email.strip().lower())
        creator = db.get(Profile, job.created_by)
        if creator and creator.email:
            recipients.add(creator.email.strip().lower())
        member_ids = [m.user_id for m in db.query(OrganizationMember).filter_by(organization_id=app_row.organization_id, status="active").all()]
        for m in db.query(Profile).filter(Profile.id.in_(member_ids)).all() if member_ids else []:
            if m.email:
                recipients.add(m.email.strip().lower())
        recipients.discard(candidate.email.strip().lower())

        if recipients:
            names = ", ".join(sorted(recipients))
            subject = f"New application: {candidate.full_name} applied for {job.title}"
            html = (
                f"<p>Hi {org_name} team,</p>"
                f"<p><b>{candidate.full_name}</b> ({candidate.email}) just applied for <b>{job.title}</b> on MAstry.</p>"
                f"<p><a href=\"{applicants_url}\">Review applicants</a></p>"
            )
            text = (
                f"Hi {org_name} team,\n\n{candidate.full_name} ({candidate.email}) just applied for {job.title} on MAstry.\n\n"
                f"Review applicants: {applicants_url}"
            )
            for addr in recipients:
                send_transactional_email(addr, subject, html, text)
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
    return serialize_application(app_row, db)
