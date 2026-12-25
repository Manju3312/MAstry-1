from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Body, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from app.services.career_agent import run_career_agent_workflow
from ai.tools.career_tools import (
    ApprovalConflictError,
    apply_to_verified_job,
    generate_application_answers,
    prepare_application,
    request_user_approval,
    record_tool_exec,
)
from app.auth.dependencies import require_roles
from app.core.database import get_db
from app.models.entities import (
    AgentApproval,
    AgentRun,
    AgentStep,
    AgentToolExecution,
    Application,
    AuditLog,
    Job,
    Organization,
    Profile,
    ResumeVersion,
)
from app.schemas.payloads import AgentRunRequest, ApproveSubmissionRequest, AutoApplyRequest
from app.services.ats import build_tailored_resume_version

router = APIRouter(prefix="/agent", tags=["agent"])


def _serialize_run(run: AgentRun, db: Session) -> dict:
    steps = db.query(AgentStep).filter_by(run_id=run.id).order_by(AgentStep.step_order.asc()).all()
    approvals = db.query(AgentApproval).filter_by(run_id=run.id).all()
    tools = db.query(AgentToolExecution).filter_by(run_id=run.id).order_by(AgentToolExecution.created_at.asc()).all()

    now = datetime.now(timezone.utc)
    dirty_expired = False
    approvals_out = []
    for ap in approvals:
        if ap.status == "pending" and ap.expires_at:
            exp = ap.expires_at if ap.expires_at.tzinfo else ap.expires_at.replace(tzinfo=timezone.utc)
            if exp < now:
                ap.status = "expired"
                ap.invalidated_reason = ap.invalidated_reason or "Approval window expired."
                dirty_expired = True
        job = db.get(Job, ap.job_id)
        org = db.get(Organization, job.organization_id) if job else None
        rv = db.get(ResumeVersion, ap.resume_version_id) if ap.resume_version_id else None
        approvals_out.append({
            "approval_id": ap.id,
            "job_id": ap.job_id,
            "job_title": job.title if job else "Job",
            "company_name": org.name if org else "Company",
            "ats_score": rv.ats_score if rv else 0,
            "resume_version_id": ap.resume_version_id,
            "resume_title": rv.title if rv else None,
            "resume_preview": rv.content_markdown if rv else None,
            "prepared_answers": ap.prepared_answers,
            "payload_hash": ap.payload_hash,
            "expires_at": ap.expires_at.isoformat() if ap.expires_at else None,
            "application_id": ap.application_id,
            "invalidated_reason": ap.invalidated_reason,
            "status": ap.status,
        })
    if dirty_expired:
        db.commit()

    return {
        "id": run.id,
        "prompt": run.prompt,
        "status": run.status,
        "current_step": run.current_step,
        "checkpoint_state": run.checkpoint_state,
        "started_at": run.started_at.isoformat(),
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
        "steps": [
            {"step_order": s.step_order, "step_name": s.step_name, "status": s.status, "summary": s.summary, "output_json": s.output_json}
            for s in steps
        ],
        "approvals": approvals_out,
        "tool_executions": [
            {"tool_name": t.tool_name, "success": t.success, "duration_ms": t.duration_ms, "output_json": t.output_json}
            for t in tools
        ],
    }


@router.post("/runs", status_code=201)
def create_agent_run(payload: AgentRunRequest, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    run = run_career_agent_workflow(
        user=user,
        prompt=payload.prompt,
        db=db,
        resume_id=payload.resume_id,
        target_job_id=payload.target_job_id,
    )
    return _serialize_run(run, db)


@router.get("/runs")
def list_agent_runs(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(AgentRun).filter_by(user_id=user.id).order_by(AgentRun.started_at.desc()).limit(30).all()
    return [_serialize_run(r, db) for r in rows]


@router.get("/runs/{run_id}")
def get_agent_run(run_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    run = db.get(AgentRun, run_id)
    if not run or run.user_id != user.id:
        raise HTTPException(404, "Agent run not found.")
    return _serialize_run(run, db)


@router.post("/runs/{run_id}/cancel")
def cancel_agent_run(run_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    run = db.get(AgentRun, run_id)
    if not run or run.user_id != user.id:
        raise HTTPException(404, "Agent run not found.")
    run.status = "cancelled"
    run.completed_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize_run(run, db)


@router.post("/approvals/{approval_id}/approve")
def approve_and_submit(
    approval_id: str,
    payload: ApproveSubmissionRequest | None = Body(default=None),
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    ap = db.get(AgentApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, "Approval item not found.")
    try:
        app_row = apply_to_verified_job(
            user,
            ap,
            db,
            idempotency_key=idempotency_key,
            expected_payload_hash=payload.payload_hash if payload else None,
            explicit_approval=True,
        )
    except ApprovalConflictError as exc:
        raise HTTPException(409, str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

    run = db.get(AgentRun, ap.run_id)
    if run:
        remaining = db.query(AgentApproval).filter_by(run_id=run.id, status="pending").count()
        if remaining == 0:
            run.status = "completed"
            run.completed_at = datetime.now(timezone.utc)
            db.commit()

    job = db.get(Job, app_row.job_id)
    if job:
        from app.api.v1.applications import notify_application_emails
        notify_application_emails(db, app_row, job, user)

    return {
        "approval_id": ap.id,
        "application_id": app_row.id,
        "job_id": app_row.job_id,
        "status": app_row.status,
        "verified": app_row.status == "submitted",
    }


@router.post("/approvals/{approval_id}/reject")
def reject_approval(approval_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    ap = db.get(AgentApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, "Approval item not found.")
    if ap.status != "pending":
        raise HTTPException(409, f"Cannot reject an approval in '{ap.status}' state.")
    ap.status = "rejected"
    ap.decided_at = datetime.now(timezone.utc)
    db.add(AuditLog(
        actor_user_id=user.id,
        action="agent_approval_rejected",
        resource_type="agent_approval",
        resource_id=ap.id,
        detail={"job_id": ap.job_id},
    ))
    run = db.get(AgentRun, ap.run_id)
    if run:
        remaining = db.query(AgentApproval).filter_by(run_id=run.id, status="pending").count()
        if remaining == 0:
            run.status = "completed"
            run.completed_at = datetime.now(timezone.utc)
    db.commit()
    return {"approval_id": ap.id, "status": "rejected"}


@router.post("/auto-apply", status_code=201)
def ai_auto_apply(
    payload: AutoApplyRequest,
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    """Prepare a tailored resume and draft answers for explicit student review.

    SECURITY: This endpoint NEVER submits an application or treats a client
    `consented` boolean as proof of informed approval. Students must review the
    returned preview and submit through POST /agent/approvals/{approval_id}/approve
    with the matching payload_hash.
    """
    if not user.email_verified:
        raise HTTPException(403, "Verify your email before preparing an application.")

    job = db.get(Job, payload.job_id)
    if not job or job.status != "published" or job.verification_status != "verified":
        raise HTTPException(404, "Verified published job not found.")

    if job.deadline_at:
        dl = job.deadline_at if job.deadline_at.tzinfo else job.deadline_at.replace(tzinfo=timezone.utc)
        if dl < datetime.now(timezone.utc):
            raise HTTPException(409, "The application deadline for this job has passed.")

    if db.query(Application).filter_by(user_id=user.id, job_id=job.id).first():
        raise HTTPException(409, "You have already applied to this job.")

    org = db.get(Organization, job.organization_id)

    rv = build_tailored_resume_version(user, job, db, resume_id=payload.resume_id)
    rv.approved_by_student = False
    rv.status = "draft"

    answers = generate_application_answers(user, job, db)

    run = AgentRun(
        user_id=user.id,
        prompt=f"Prepare tailored resume and application preview for {job.title}",
        status="awaiting_approval",
        current_step="awaiting_approval",
    )
    db.add(run)
    db.flush()

    ap = prepare_application(run.id, user, job, rv, answers, db)
    req_info = request_user_approval(ap)
    import time as _time
    record_tool_exec(db, run.id, "request_user_approval", {"approval_id": ap.id}, req_info, _time.perf_counter())
    db.add(AgentStep(
        run_id=run.id,
        step_order=1,
        step_name="Prepare Application Preview",
        status="completed",
        summary=f"Prepared draft tailored resume (ATS {rv.ats_score}/100) and answers awaiting explicit student approval.",
        output_json={"approval_id": ap.id, "job_id": job.id, "payload_hash": ap.payload_hash},
    ))
    db.add(AuditLog(
        actor_user_id=user.id,
        action="agent_approval_prepared",
        resource_type="agent_approval",
        resource_id=ap.id,
        detail={"job_id": job.id, "resume_version_id": rv.id, "payload_hash": ap.payload_hash},
    ))
    db.commit()
    db.refresh(ap)

    return {
        "approval_id": ap.id,
        "run_id": run.id,
        "application_id": None,
        "job_id": job.id,
        "job_title": job.title,
        "company_name": org.name if org else "Company",
        "resume_version_id": rv.id,
        "resume_title": rv.title,
        "resume_preview": rv.content_markdown,
        "ats_score": rv.ats_score,
        "answers": answers,
        "payload_hash": ap.payload_hash,
        "expires_at": ap.expires_at.isoformat() if ap.expires_at else None,
        "requires_explicit_approval": True,
        "status": "awaiting_approval",
    }
