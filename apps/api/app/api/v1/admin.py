from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.auth.dependencies import require_roles
from app.core.database import get_db
from app.models.entities import (
    Application,
    AuditLog,
    Community,
    CommunityMember,
    Job,
    JobStatusHistory,
    ModerationReport,
    Organization,
    OrganizationMember,
    OrganizationVerification,
    Payment,
    Plan,
    Profile,
    Role,
    Subscription,
    UserRole,
)
from app.schemas.payloads import ReportResolveRequest, StatusDecisionRequest, UserStatusRequest

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/overview")
def admin_overview(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return {
        "users": db.query(Profile).count(),
        "organizations": db.query(Organization).count(),
        "pending_verifications": db.query(Organization).filter_by(verification_status="pending").count(),
        "pending_jobs": db.query(Job).filter_by(status="pending_review").count(),
        "published_jobs": db.query(Job).filter_by(status="published").count(),
        "applications": db.query(Application).count(),
        "communities": db.query(Community).count(),
        "open_reports": db.query(ModerationReport).filter_by(status="open").count(),
    }


@router.get("/organizations")
def admin_organizations(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Organization).order_by(Organization.created_at.desc()).all()
    return [
        {
            "id": o.id,
            "kind": o.kind,
            "name": o.name,
            "legal_name": o.legal_name,
            "official_email": o.official_email,
            "website": o.website,
            "verification_status": o.verification_status,
            "created_at": o.created_at.isoformat(),
        }
        for o in rows
    ]


@router.post("/organizations/{org_id}/decision")
def decide_organization(org_id: str, payload: StatusDecisionRequest, user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    approved = payload.decision == "approve"
    org.verification_status = "verified" if approved else "rejected"
    db.query(OrganizationMember).filter_by(organization_id=org.id).update({"status": "active" if approved else "rejected"})
    org_role_ids = [
        r.id for r in db.query(Role).filter(Role.name.in_(["recruiter", "employer_admin", "institution_admin"])).all()
    ]
    for om in db.query(OrganizationMember).filter_by(organization_id=org.id).all():
        if org_role_ids:
            db.query(UserRole).filter(
                UserRole.user_id == om.user_id,
                UserRole.role_id.in_(org_role_ids),
            ).update({"status": "active" if approved else "rejected"}, synchronize_session=False)
    ov = db.query(OrganizationVerification).filter_by(organization_id=org.id).first()
    if ov:
        ov.status = "approved" if approved else "rejected"
        ov.reviewed_by = user.id
        ov.review_note = payload.note
        ov.reviewed_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor_user_id=user.id, action=f"organization_{payload.decision}", resource_type="organization", resource_id=org.id, detail={"note": payload.note}))
    db.commit()
    return {"id": org.id, "verification_status": org.verification_status}


@router.get("/jobs")
def admin_jobs(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Job).order_by(Job.created_at.desc()).all()
    return [
        {
            "id": j.id,
            "title": j.title,
            "company_name": j.organization.name if j.organization else "Company",
            "status": j.status,
            "verification_status": j.verification_status,
            "city": j.city,
            "work_mode": j.work_mode,
        }
        for j in rows
    ]


@router.post("/jobs/{job_id}/decision")
def decide_job(job_id: str, payload: StatusDecisionRequest, user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found.")
    prev = job.status
    if payload.decision == "approve":
        job.status = "published"
        job.verification_status = "verified"
    else:
        job.status = "rejected"
        job.verification_status = "rejected"
    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status=job.status, changed_by=user.id, note=payload.note))
    db.add(AuditLog(actor_user_id=user.id, action=f"job_{payload.decision}", resource_type="job", resource_id=job.id, detail={"note": payload.note}))
    db.commit()
    return {"id": job.id, "status": job.status, "verification_status": job.verification_status}


@router.get("/users")
def admin_users(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Profile).order_by(Profile.created_at.desc()).limit(200).all()
    return [{"id": u.id, "email": u.email, "full_name": u.full_name, "account_type": u.account_type, "email_verified": u.email_verified, "status": u.status} for u in rows]


@router.get("/audit-logs")
def admin_audit_logs(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(200).all()
    return [{"id": a.id, "actor_user_id": a.actor_user_id, "action": a.action, "resource_type": a.resource_type, "resource_id": a.resource_id, "detail": a.detail, "created_at": a.created_at.isoformat()} for a in rows]


@router.get("/reports")
def admin_reports(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(ModerationReport).order_by(ModerationReport.created_at.desc()).all()
    return [{"id": r.id, "target_type": r.target_type, "target_id": r.target_id, "reason": r.reason, "status": r.status, "created_at": r.created_at.isoformat()} for r in rows]


@router.get("/plans")
def admin_plans(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Plan).all()
    return [{"id": p.id, "code": p.code, "name": p.name, "audience": p.audience, "price_inr": p.price_inr, "features": p.features_json} for p in rows]


@router.patch("/users/{user_id}/status")
def admin_update_user_status(user_id: str, payload: UserStatusRequest, user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    target = db.get(Profile, user_id)
    if not target:
        raise HTTPException(404, "User not found.")
    if target.id == user.id:
        raise HTTPException(400, "Cannot change your own admin account status.")
    if payload.status not in {"active", "suspended", "deleted"}:
        raise HTTPException(422, "Invalid user status.")
    target.status = payload.status
    db.add(AuditLog(actor_user_id=user.id, action=f"user_status_{payload.status}", resource_type="profile", resource_id=target.id))
    db.commit()
    return {"id": target.id, "status": target.status}


@router.post("/reports/{report_id}/resolve")
def admin_resolve_report(report_id: str, payload: ReportResolveRequest, user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    report = db.get(ModerationReport, report_id)
    if not report:
        raise HTTPException(404, "Report not found.")
    if payload.status not in {"resolved", "dismissed", "open"}:
        raise HTTPException(422, "Invalid report status.")
    report.status = payload.status
    report.resolved_by = user.id
    db.add(AuditLog(actor_user_id=user.id, action=f"report_{payload.status}", resource_type="moderation_report", resource_id=report.id, detail={"note": payload.note}))
    db.commit()
    return {"id": report.id, "status": report.status}


@router.get("/communities")
def admin_communities(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Community).order_by(Community.created_at.desc()).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "slug": c.slug,
            "category": c.category,
            "visibility": c.visibility,
            "members_count": db.query(CommunityMember).filter_by(community_id=c.id).count(),
            "created_at": c.created_at.isoformat(),
        }
        for c in rows
    ]


@router.get("/subscriptions")
def admin_subscriptions(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    subs = db.query(Subscription).order_by(Subscription.current_period_start.desc()).all()
    payments = db.query(Payment).order_by(Payment.created_at.desc()).limit(50).all()

    def _email(user_id: str) -> str:
        prof = db.get(Profile, user_id)
        return prof.email if prof else ""

    def _plan_code(plan_id: str) -> str:
        pl = db.get(Plan, plan_id)
        return pl.code if pl else ""

    return {
        "subscriptions": [
            {
                "id": s.id,
                "user_email": _email(s.user_id),
                "plan_code": _plan_code(s.plan_id),
                "status": s.status,
            }
            for s in subs
        ],
        "payments": [
            {
                "id": p.id,
                "user_email": _email(p.user_id),
                "provider_order_id": p.provider_order_id,
                "amount_inr": p.amount_inr,
                "status": p.status,
                "created_at": p.created_at.isoformat(),
            }
            for p in payments
        ],
    }
