from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.auth.dependencies import require_roles
from app.core.config import settings
from app.core.database import get_db
from app.integrations.email import email_configured, send_transactional_email
from app.integrations.email_templates import org_verification_email
from app.integrations.supabase_client import create_signed_private_url, sync_supabase_trusted_role
from app.models.entities import (
    AccountRoleRequest,
    Application,
    AuditLog,
    Community,
    CommunityMember,
    Institution,
    Job,
    JobStatusHistory,
    JobVerification,
    ModerationReport,
    Notification,
    Organization,
    OrganizationMember,
    OrganizationVerification,
    Payment,
    Plan,
    Profile,
    ProfileVerification,
    Role,
    Subscription,
    UserRole,
)
from app.schemas.payloads import (
    ReportResolveRequest,
    StatusDecisionRequest,
    UserStatusRequest,
    VerificationDecisionRequest,
)
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/admin", tags=["admin"])


def _email_org_decision(db: Session, org: Organization, approved: bool, note: str) -> None:
    """Notify the organization about a verification decision (best-effort)."""
    if not email_configured() or not org.official_email:
        return
    try:
        subj, html, text = org_verification_email(org.name, approved, note, settings.web_origin)
        send_transactional_email(
            org.official_email, subj, html, text,
            db=db, category="recruiter",
            idempotency_key=f"org-decision-{org.id}-{approved}-{org.verification_status}",
            background=True,
        )
        db.commit()
    except Exception:
        pass


def _activate_role_assignment(db: Session, user_id: str, role_name: str, organization_id: str | None = None) -> None:
    role_row = db.query(Role).filter_by(name=role_name).first()
    if role_row:
        ur = db.query(UserRole).filter_by(user_id=user_id, role_id=role_row.id).first()
        if ur:
            ur.status = "active"
        else:
            db.add(UserRole(user_id=user_id, role_id=role_row.id, status="active"))

    if organization_id:
        om = db.query(OrganizationMember).filter_by(organization_id=organization_id, user_id=user_id).first()
        if om:
            om.role = role_name
            om.status = "active"
        else:
            db.add(OrganizationMember(organization_id=organization_id, user_id=user_id, role=role_name, status="active"))

    profile = db.get(Profile, user_id)
    if profile:
        if role_name == "institution_admin":
            profile.account_type = "institution"
            sync_supabase_trusted_role(user_id, "institution")
        elif role_name == "employer_admin":
            profile.account_type = "employer"
            sync_supabase_trusted_role(user_id, "employer")
        elif role_name == "recruiter":
            profile.account_type = "recruiter"
            sync_supabase_trusted_role(user_id, "recruiter")


def _apply_org_decision(
    db: Session,
    org: Organization,
    approved: bool,
    reviewer_id: str,
    note: str = "",
) -> None:
    org.verification_status = "verified" if approved else "rejected"
    members = db.query(OrganizationMember).filter_by(organization_id=org.id).all()
    for om in members:
        om.status = "active" if approved else "rejected"
        if approved:
            target_role = om.role if om.role != "tpo" else "institution_admin"
            _activate_role_assignment(db, om.user_id, target_role, None)
            pending_reqs = (
                db.query(AccountRoleRequest)
                .filter_by(user_id=om.user_id, organization_id=org.id, status="pending")
                .all()
            )
            for req in pending_reqs:
                req.status = "approved"
                req.reviewed_by = reviewer_id
                req.reviewed_at = datetime.now(timezone.utc)
                req.review_note = note or "Approved with organization verification"
        else:
            org_role_ids = [
                r.id for r in db.query(Role).filter(Role.name.in_(["recruiter", "employer_admin", "institution_admin"])).all()
            ]
            if org_role_ids:
                db.query(UserRole).filter(
                    UserRole.user_id == om.user_id,
                    UserRole.role_id.in_(org_role_ids),
                ).update({"status": "rejected"}, synchronize_session=False)

    if org.kind == "institution":
        inst = db.query(Institution).filter((Institution.slug == org.slug) | (Institution.name == org.name)).first()
        if inst:
            inst.verified = approved

    for ov in db.query(OrganizationVerification).filter_by(organization_id=org.id, status="pending").all():
        ov.status = "approved" if approved else "rejected"
        ov.reviewed_by = reviewer_id
        ov.review_note = note
        ov.reviewed_at = datetime.now(timezone.utc)


@router.get("/overview")
def admin_overview(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    role_counts: dict[str, int] = {}
    for r in db.query(Role).all():
        role_counts[r.name] = db.query(UserRole).filter_by(role_id=r.id, status="active").count()

    return {
        "users": db.query(Profile).count(),
        "students": role_counts.get("student", 0),
        "recruiters": role_counts.get("recruiter", 0),
        "company_admins": role_counts.get("employer_admin", 0),
        "institution_admins": role_counts.get("institution_admin", 0),
        "organizations": db.query(Organization).count(),
        "pending_verifications": db.query(Organization).filter_by(verification_status="pending").count(),
        "pending_company_verifications": db.query(Organization).filter_by(kind="employer", verification_status="pending").count(),
        "pending_institution_verifications": db.query(Organization).filter_by(kind="institution", verification_status="pending").count(),
        "pending_role_requests": db.query(AccountRoleRequest).filter_by(status="pending").count(),
        "pending_profile_verifications": db.query(ProfileVerification).filter_by(status="pending").count(),
        "pending_jobs": db.query(Job).filter_by(status="pending_review").count(),
        "published_jobs": db.query(Job).filter_by(status="published").count(),
        "suspended_accounts": db.query(Profile).filter_by(status="suspended").count(),
        "applications": db.query(Application).count(),
        "communities": db.query(Community).count(),
        "open_reports": db.query(ModerationReport).filter_by(status="open").count(),
    }


@router.get("/role-requests")
def admin_list_role_requests(status: str = "", user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    q = db.query(AccountRoleRequest)
    if status.strip():
        q = q.filter_by(status=status.strip())
    rows = q.order_by(AccountRoleRequest.created_at.desc()).limit(200).all()
    out = []
    for r in rows:
        applicant = db.get(Profile, r.user_id)
        org = db.get(Organization, r.organization_id) if r.organization_id else None
        out.append({
            "id": r.id,
            "user_id": r.user_id,
            "user_name": applicant.full_name if applicant else "User",
            "user_email": applicant.email if applicant else "",
            "email_verified": applicant.email_verified if applicant else False,
            "requested_role": r.requested_role,
            "organization_id": r.organization_id,
            "organization_name": org.name if org else None,
            "organization_status": org.verification_status if org else None,
            "status": r.status,
            "applicant_note": r.applicant_note,
            "review_note": r.review_note,
            "reviewed_by": r.reviewed_by,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "created_at": r.created_at.isoformat(),
        })
    return out


@router.post("/role-requests/{req_id}/approve")
def admin_approve_role_request(
    req_id: str,
    payload: VerificationDecisionRequest | None = None,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    req = db.get(AccountRoleRequest, req_id)
    if not req:
        raise HTTPException(404, "Role request not found.")
    if req.status != "pending":
        raise HTTPException(409, f"Role request has already been processed (status: {req.status}).")

    note = (payload.note if payload else "").strip()
    if req.organization_id:
        org = db.get(Organization, req.organization_id)
        if not org:
            raise HTTPException(404, "Associated organization not found.")

    _activate_role_assignment(db, req.user_id, req.requested_role, req.organization_id)
    req.status = "approved"
    req.reviewed_by = user.id
    req.reviewed_at = datetime.now(timezone.utc)
    req.review_note = note or "Approved by MAstry Super Admin"

    db.add(
        Notification(
            user_id=req.user_id,
            title="Role request approved",
            body=f"Your request for {req.requested_role.replace('_', ' ')} access has been approved.",
            kind="role",
            action_url="/recruiter/company" if req.requested_role == "employer_admin" else ("/campus/dashboard" if req.requested_role == "institution_admin" else "/recruiter/dashboard"),
        )
    )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="role_request_approved",
            resource_type="account_role_request",
            resource_id=req.id,
            detail={"target_user_id": req.user_id, "requested_role": req.requested_role, "note": note},
        )
    )
    db.commit()
    return {"id": req.id, "status": req.status, "requested_role": req.requested_role}


@router.post("/role-requests/{req_id}/reject")
def admin_reject_role_request(
    req_id: str,
    payload: VerificationDecisionRequest,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    req = db.get(AccountRoleRequest, req_id)
    if not req:
        raise HTTPException(404, "Role request not found.")
    if req.status != "pending":
        raise HTTPException(409, f"Role request has already been processed (status: {req.status}).")

    note = payload.note.strip()
    if not note:
        raise HTTPException(422, "Provide a review reason when rejecting a role request.")

    req.status = "rejected"
    req.reviewed_by = user.id
    req.reviewed_at = datetime.now(timezone.utc)
    req.review_note = note

    if req.organization_id:
        om = db.query(OrganizationMember).filter_by(organization_id=req.organization_id, user_id=req.user_id).first()
        if om:
            om.status = "rejected"

    db.add(
        Notification(
            user_id=req.user_id,
            title="Role request rejected",
            body=f"Your {req.requested_role.replace('_', ' ')} request was not approved: {note}",
            kind="role",
            action_url="/pending-approval",
        )
    )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="role_request_rejected",
            resource_type="account_role_request",
            resource_id=req.id,
            detail={"target_user_id": req.user_id, "requested_role": req.requested_role, "note": note},
        )
    )
    db.commit()
    return {"id": req.id, "status": req.status}


@router.get("/profile-verifications")
def admin_list_profile_verifications(status: str = "", user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    q = db.query(ProfileVerification)
    if status.strip():
        q = q.filter_by(status=status.strip())
    rows = q.order_by(ProfileVerification.created_at.desc()).limit(200).all()
    out = []
    for r in rows:
        prof = db.get(Profile, r.user_id)
        out.append({
            "id": r.id,
            "user_id": r.user_id,
            "user_name": prof.full_name if prof else "Student",
            "user_email": prof.email if prof else "",
            "email_verified": prof.email_verified if prof else False,
            "verification_kind": r.verification_kind,
            "verification_method": r.verification_method,
            "institution_id": r.institution_id,
            "status": r.status,
            "review_notes": r.review_notes,
            "reviewed_by": r.reviewed_by,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            "evidence_url": create_signed_private_url("profile-verification-private", r.evidence_object_path, 300)
            if r.evidence_object_path
            else None,
            "created_at": r.created_at.isoformat(),
        })
    return out


@router.post("/profile-verifications/{ver_id}/approve")
def admin_approve_profile_verification(
    ver_id: str,
    payload: VerificationDecisionRequest | None = None,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    row = db.get(ProfileVerification, ver_id)
    if not row:
        raise HTTPException(404, "Profile verification submission not found.")

    note = (payload.note if payload else "").strip()
    expires_days = payload.expires_days if payload and payload.expires_days else 365
    now = datetime.now(timezone.utc)
    row.status = "verified"
    row.reviewed_by = user.id
    row.reviewed_at = now
    row.review_notes = note or "Verified by MAstry team"
    row.expires_at = now + timedelta(days=expires_days)

    db.add(
        Notification(
            user_id=row.user_id,
            title="Student profile verified",
            body="Your MAstry student verification has been approved.",
            kind="verification",
            action_url="/dashboard/verification",
        )
    )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="profile_verification_approved",
            resource_type="profile_verification",
            resource_id=row.id,
            detail={"target_user_id": row.user_id, "note": note},
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/profile-verifications/{ver_id}/reject")
def admin_reject_profile_verification(
    ver_id: str,
    payload: VerificationDecisionRequest,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    row = db.get(ProfileVerification, ver_id)
    if not row:
        raise HTTPException(404, "Profile verification submission not found.")

    status_map = {
        "reject": "rejected",
        "rejected": "rejected",
        "needs_resubmission": "needs_resubmission",
        "changes_requested": "needs_resubmission",
        "expire": "expired",
        "expired": "expired",
        "revoke": "rejected",
    }
    target_status = status_map.get(payload.decision.lower(), "rejected")
    note = payload.note.strip()
    if not note:
        raise HTTPException(422, "Provide review notes when rejecting or requesting resubmission.")

    row.status = target_status
    row.reviewed_by = user.id
    row.reviewed_at = datetime.now(timezone.utc)
    row.review_notes = note

    db.add(
        Notification(
            user_id=row.user_id,
            title=f"Profile verification: {target_status.replace('_', ' ')}",
            body=note,
            kind="verification",
            action_url="/dashboard/verification",
        )
    )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action=f"profile_verification_{target_status}",
            resource_type="profile_verification",
            resource_id=row.id,
            detail={"target_user_id": row.user_id, "note": note},
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/organization-verifications")
def admin_list_org_verifications(kind: str = "", user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(OrganizationVerification).order_by(OrganizationVerification.created_at.desc()).limit(200).all()
    out = []
    for ov in rows:
        org = db.get(Organization, ov.organization_id)
        if not org:
            continue
        if kind.strip() and org.kind != kind.strip():
            continue
        sub_prof = db.get(Profile, ov.submitted_by)
        out.append({
            "id": ov.id,
            "organization_id": org.id,
            "kind": org.kind,
            "organization_name": org.name,
            "official_email": org.official_email,
            "website": org.website,
            "organization_status": org.verification_status,
            "submitted_by_email": sub_prof.email if sub_prof else "",
            "registration_ref": ov.registration_ref,
            "document_notes": ov.document_notes,
            "status": ov.status,
            "review_note": ov.review_note,
            "reviewed_by": ov.reviewed_by,
            "reviewed_at": ov.reviewed_at.isoformat() if ov.reviewed_at else None,
            "evidence_url": create_signed_private_url("organization-verification-private", ov.evidence_object_path, 300)
            if ov.evidence_object_path
            else None,
            "created_at": ov.created_at.isoformat(),
        })
    return out


@router.post("/organization-verifications/{ver_id}/approve")
def admin_approve_org_verification(
    ver_id: str,
    payload: VerificationDecisionRequest | None = None,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    ov = db.get(OrganizationVerification, ver_id)
    if not ov:
        raise HTTPException(404, "Organization verification submission not found.")
    org = db.get(Organization, ov.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found.")

    note = (payload.note if payload else "").strip()
    _apply_org_decision(db, org, True, user.id, note or "Verified organization")
    ov.status = "approved"
    ov.reviewed_by = user.id
    ov.reviewed_at = datetime.now(timezone.utc)
    ov.review_note = note or "Verified organization"

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_verification_approved",
            resource_type="organization_verification",
            resource_id=ov.id,
            detail={"organization_id": org.id, "note": note},
        )
    )
    db.commit()
    _email_org_decision(db, org, True, note or "Verified organization")
    realtime_hub.emit("admin:queues", "verification.updated", {"kind": "organization", "id": org.id})
    realtime_hub.emit("public:marketplace", "employer.verified", {"id": org.id, "name": org.name})
    return {"id": ov.id, "status": ov.status, "organization_status": org.verification_status}


@router.post("/organization-verifications/{ver_id}/reject")
def admin_reject_org_verification(
    ver_id: str,
    payload: VerificationDecisionRequest,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    ov = db.get(OrganizationVerification, ver_id)
    if not ov:
        raise HTTPException(404, "Organization verification submission not found.")
    org = db.get(Organization, ov.organization_id)
    if not org:
        raise HTTPException(404, "Organization not found.")

    note = payload.note.strip()
    if not note:
        raise HTTPException(422, "Provide review notes when rejecting organization verification.")

    _apply_org_decision(db, org, False, user.id, note)
    ov.status = "rejected"
    ov.reviewed_by = user.id
    ov.reviewed_at = datetime.now(timezone.utc)
    ov.review_note = note

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_verification_rejected",
            resource_type="organization_verification",
            resource_id=ov.id,
            detail={"organization_id": org.id, "note": note},
        )
    )
    db.commit()
    _email_org_decision(db, org, False, note)
    return {"id": ov.id, "status": ov.status, "organization_status": org.verification_status}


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
    _apply_org_decision(db, org, approved, user.id, payload.note)
    db.add(AuditLog(actor_user_id=user.id, action=f"organization_{payload.decision}", resource_type="organization", resource_id=org.id, detail={"note": payload.note}))
    db.commit()
    return {"id": org.id, "verification_status": org.verification_status}


@router.get("/job-verifications")
def admin_list_job_verifications(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(JobVerification).order_by(JobVerification.submitted_at.desc()).limit(200).all()
    out = []
    for jv in rows:
        job = db.get(Job, jv.job_id)
        if not job:
            continue
        org = db.get(Organization, job.organization_id)
        out.append({
            "id": jv.id,
            "job_id": job.id,
            "job_title": job.title,
            "job_status": job.status,
            "job_verification_status": job.verification_status,
            "company_name": org.name if org else "Company",
            "organization_verification_status": org.verification_status if org else "pending",
            "city": job.city,
            "work_mode": job.work_mode,
            "verification_method": jv.verification_method,
            "status": jv.status,
            "note": jv.note,
            "evidence_url": create_signed_private_url("job-verification-private", jv.evidence_object_path, 300)
            if jv.evidence_object_path
            else None,
            "submitted_at": jv.submitted_at.isoformat() if jv.submitted_at else None,
            "reviewed_at": jv.reviewed_at.isoformat() if jv.reviewed_at else None,
        })
    return out


@router.post("/job-verifications/{ver_id}/approve")
def admin_approve_job_verification(
    ver_id: str,
    payload: VerificationDecisionRequest | None = None,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    jv = db.get(JobVerification, ver_id)
    if not jv:
        raise HTTPException(404, "Job verification record not found.")
    job = db.get(Job, jv.job_id)
    if not job:
        raise HTTPException(404, "Job not found.")
    org = db.get(Organization, job.organization_id)
    if not org or org.verification_status != "verified":
        raise HTTPException(409, "Parent employer organization must be verified before approving this job.")

    note = (payload.note if payload else "").strip()
    prev = job.status
    now = datetime.now(timezone.utc)
    jv.status = "verified"
    jv.reviewed_by = user.id
    jv.reviewed_at = now
    jv.note = note or jv.note or "Approved & published"
    job.status = "published"
    job.verification_status = "verified"

    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status="published", changed_by=user.id, note=jv.note))
    db.add(AuditLog(actor_user_id=user.id, action="job_verification_approved", resource_type="job_verification", resource_id=jv.id, detail={"job_id": job.id, "note": note}))
    db.commit()
    realtime_hub.emit("admin:queues", "verification.updated", {"kind": "job", "id": job.id})
    realtime_hub.emit("public:marketplace", "job.published", {"id": job.id, "slug": job.slug, "title": job.title})
    realtime_hub.emit(f"org:{job.organization_id}", "job.updated", {"id": job.id, "status": job.status})
    return {"id": jv.id, "status": jv.status, "job_status": job.status}


@router.post("/job-verifications/{ver_id}/reject")
def admin_reject_job_verification(
    ver_id: str,
    payload: VerificationDecisionRequest,
    user: Profile = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    jv = db.get(JobVerification, ver_id)
    if not jv:
        raise HTTPException(404, "Job verification record not found.")
    job = db.get(Job, jv.job_id)
    if not job:
        raise HTTPException(404, "Job not found.")

    status_map = {
        "reject": "rejected",
        "rejected": "rejected",
        "changes_requested": "changes_requested",
        "revoke": "revoked",
        "revoked": "revoked",
    }
    target = status_map.get(payload.decision.lower(), "rejected")
    note = payload.note.strip()
    if not note:
        raise HTTPException(422, "Provide review notes for job rejection or requested changes.")

    prev = job.status
    now = datetime.now(timezone.utc)
    jv.status = target
    jv.reviewed_by = user.id
    jv.reviewed_at = now
    jv.note = note
    job.verification_status = target
    job.status = "rejected" if target in {"rejected", "revoked"} else "draft"

    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status=job.status, changed_by=user.id, note=note))
    db.add(AuditLog(actor_user_id=user.id, action=f"job_verification_{target}", resource_type="job_verification", resource_id=jv.id, detail={"job_id": job.id, "note": note}))
    db.commit()
    realtime_hub.emit("admin:queues", "verification.updated", {"kind": "job", "id": job.id})
    realtime_hub.emit("public:marketplace", "job.published", {"id": job.id, "slug": job.slug, "title": job.title})
    realtime_hub.emit(f"org:{job.organization_id}", "job.updated", {"id": job.id, "status": job.status})
    return {"id": jv.id, "status": jv.status, "job_status": job.status}


@router.get("/jobs")
def admin_jobs(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Job).order_by(Job.created_at.desc()).all()
    return [
        {
            "id": j.id,
            "title": j.title,
            "company_name": j.organization.name if j.organization else "Company",
            "organization_verification_status": j.organization.verification_status if j.organization else "pending",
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
    org = db.get(Organization, job.organization_id)
    if payload.decision == "approve" and (not org or org.verification_status != "verified"):
        raise HTTPException(409, "Organization must be verified before approving jobs.")
    prev = job.status
    if payload.decision == "approve":
        job.status = "published"
        job.verification_status = "verified"
    elif payload.decision == "changes_requested":
        job.status = "draft"
        job.verification_status = "changes_requested"
    else:
        job.status = "rejected"
        job.verification_status = "rejected"

    for jv in db.query(JobVerification).filter_by(job_id=job.id, status="pending").all():
        jv.status = job.verification_status
        jv.reviewed_by = user.id
        jv.reviewed_at = datetime.now(timezone.utc)
        jv.note = payload.note

    db.add(JobStatusHistory(job_id=job.id, previous_status=prev, new_status=job.status, changed_by=user.id, note=payload.note))
    db.add(AuditLog(actor_user_id=user.id, action=f"job_{payload.decision}", resource_type="job", resource_id=job.id, detail={"note": payload.note}))
    db.commit()
    return {"id": job.id, "status": job.status, "verification_status": job.verification_status}


@router.get("/users")
def admin_users(user: Profile = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(Profile).order_by(Profile.created_at.desc()).limit(200).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "account_type": u.account_type,
            "email_verified": u.email_verified,
            "status": u.status,
        }
        for u in rows
    ]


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
