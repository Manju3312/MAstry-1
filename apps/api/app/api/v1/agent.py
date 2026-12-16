from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from ai.graphs.career_agent_graph import run_career_agent_workflow
from ai.tools.career_tools import apply_to_verified_job
from app.auth.dependencies import require_roles
from app.core.database import get_db
from app.models.entities import (
    AgentApproval,
    AgentRun,
    AgentStep,
    AgentToolExecution,
    Job,
    Organization,
    Profile,
    ResumeVersion,
)
from app.schemas.payloads import AgentRunRequest

router = APIRouter(prefix="/agent", tags=["agent"])


def _serialize_run(run: AgentRun, db: Session) -> dict:
    steps = db.query(AgentStep).filter_by(run_id=run.id).order_by(AgentStep.step_order.asc()).all()
    approvals = db.query(AgentApproval).filter_by(run_id=run.id).all()
    tools = db.query(AgentToolExecution).filter_by(run_id=run.id).order_by(AgentToolExecution.created_at.asc()).all()

    approvals_out = []
    for ap in approvals:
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
            "status": ap.status,
        })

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
    user: Profile = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
):
    ap = db.get(AgentApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, "Approval item not found.")
    try:
        app_row = apply_to_verified_job(user, ap, db, idempotency_key=idempotency_key)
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

    return {"approval_id": ap.id, "application_id": app_row.id, "status": app_row.status}


@router.post("/approvals/{approval_id}/reject")
def reject_approval(approval_id: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    ap = db.get(AgentApproval, approval_id)
    if not ap or ap.user_id != user.id:
        raise HTTPException(404, "Approval item not found.")
    ap.status = "rejected"
    ap.decided_at = datetime.now(timezone.utc)
    db.commit()
    return {"approval_id": ap.id, "status": "rejected"}
