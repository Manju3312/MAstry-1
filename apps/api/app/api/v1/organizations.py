from __future__ import annotations

import secrets
from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.auth.dependencies import get_active_role_names, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import validate_role_email
from app.integrations.supabase_client import create_signed_private_url, upload_private_object
from app.models.entities import (
    AccountRoleRequest,
    AuditLog,
    Organization,
    OrganizationMember,
    OrganizationVerification,
    Profile,
)
from app.schemas.payloads import MemberInviteRequest, MemberUpdateRequest, OrganizationCreateRequest

router = APIRouter(prefix="/organizations", tags=["organizations"])

ALLOWED_DOC_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}


def _get_org_and_membership(org_id: str, user_id: str, db: Session) -> tuple[Organization, OrganizationMember]:
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Organization not found.")
    membership = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=user_id).first()
    if not membership or membership.status == "rejected":
        raise HTTPException(403, "You are not a member of this organization.")
    return org, membership


@router.post("", status_code=201)
def create_organization(payload: OrganizationCreateRequest, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    kind = payload.kind.strip().lower()
    if kind not in {"employer", "institution"}:
        raise HTTPException(422, "Organization kind must be 'employer' or 'institution'.")

    official_email = (payload.official_email or user.email).lower().strip()
    if domain_err := validate_role_email(official_email, kind):
        raise HTTPException(422, domain_err)

    active_roles = set(get_active_role_names(db, user.id))
    needed_admin_role = "institution_admin" if kind == "institution" else "employer_admin"

    slug = f"{payload.name.lower().replace(' ', '-')[:40]}-{secrets.token_hex(3)}"
    org = Organization(
        kind=kind,
        name=payload.name.strip(),
        legal_name=(payload.legal_name or payload.name).strip(),
        slug=slug,
        website=payload.website,
        official_email=official_email,
        industry=payload.industry,
        company_size=payload.company_size,
        city=payload.city,
        state=payload.state,
        description=payload.description,
        verification_status="pending",
        created_by=user.id,
    )
    db.add(org)
    db.flush()

    member_status = "active" if needed_admin_role in active_roles else "pending"
    existing_mem = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=user.id).first()
    if existing_mem:
        existing_mem.role = needed_admin_role
        existing_mem.status = member_status
    else:
        db.add(
            OrganizationMember(
                organization_id=org.id,
                user_id=user.id,
                role=needed_admin_role,
                status=member_status,
            )
        )

    db.add(
        OrganizationVerification(
            organization_id=org.id,
            submitted_by=user.id,
            registration_ref=payload.registration_ref,
            status="pending",
        )
    )

    if needed_admin_role not in active_roles:
        existing_req = (
            db.query(AccountRoleRequest)
            .filter_by(user_id=user.id, requested_role=needed_admin_role, status="pending")
            .first()
        )
        if existing_req:
            existing_req.organization_id = org.id
        else:
            db.add(
                AccountRoleRequest(
                    user_id=user.id,
                    requested_role=needed_admin_role,
                    organization_id=org.id,
                    status="pending",
                )
            )

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_created",
            resource_type="organization",
            resource_id=org.id,
            detail={"kind": kind},
        )
    )
    db.commit()
    return {
        "id": org.id,
        "kind": org.kind,
        "name": org.name,
        "legal_name": org.legal_name,
        "verification_status": org.verification_status,
        "membership_status": member_status,
    }


@router.get("/me")
def get_my_organizations(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    memberships = db.query(OrganizationMember).filter_by(user_id=user.id).all()
    out = []
    for m in memberships:
        org = db.get(Organization, m.organization_id)
        if not org:
            continue
        team = db.query(OrganizationMember).filter_by(organization_id=org.id).all()
        team_list = []
        for tm in team:
            prof = db.get(Profile, tm.user_id)
            team_list.append({
                "id": tm.id,
                "user_id": tm.user_id,
                "full_name": prof.full_name if prof else "",
                "email": prof.email if prof else "",
                "role": tm.role,
                "status": tm.status,
            })
        out.append({
            "id": org.id,
            "kind": org.kind,
            "name": org.name,
            "legal_name": org.legal_name,
            "slug": org.slug,
            "website": org.website,
            "official_email": org.official_email,
            "industry": org.industry,
            "company_size": org.company_size,
            "city": org.city,
            "state": org.state,
            "description": org.description,
            "verification_status": org.verification_status,
            "my_role": m.role,
            "my_status": m.status,
            "team": team_list,
        })
    return out


@router.post("/{org_id}/verification", status_code=201)
async def submit_organization_verification(
    org_id: str,
    registration_ref: str = Form(...),
    document_notes: str = Form(""),
    evidence: UploadFile | None = File(None),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    org, _ = _get_org_and_membership(org_id, user.id, db)

    evidence_path: str | None = None
    if evidence is not None and evidence.filename:
        ext = Path(evidence.filename).suffix.lower()
        if ext not in ALLOWED_DOC_EXTS:
            raise HTTPException(422, "Only PDF, PNG, JPG, and WEBP documents are allowed.")
        raw = await evidence.read()
        if len(raw) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"Document exceeds {settings.max_upload_mb}MB limit.")
        evidence_path = f"{org.id}/{uuid4().hex}{ext}"
        upload_private_object(
            "organization-verification-private",
            evidence_path,
            raw,
            evidence.content_type or "application/octet-stream",
        )

    ov = OrganizationVerification(
        organization_id=org.id,
        submitted_by=user.id,
        registration_ref=registration_ref.strip(),
        document_notes=document_notes.strip() or None,
        evidence_object_path=evidence_path,
        status="pending",
    )
    db.add(ov)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_verification_submitted",
            resource_type="organization",
            resource_id=org.id,
            detail={"has_evidence": bool(evidence_path)},
        )
    )
    db.commit()
    return {
        "id": ov.id,
        "organization_id": org.id,
        "status": ov.status,
        "organization_status": org.verification_status,
        "evidence_object_path": ov.evidence_object_path,
    }


@router.get("/{org_id}/verification")
def get_organization_verification(org_id: str, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    org, _ = _get_org_and_membership(org_id, user.id, db)
    rows = (
        db.query(OrganizationVerification)
        .filter_by(organization_id=org.id)
        .order_by(OrganizationVerification.created_at.desc())
        .all()
    )
    return {
        "organization": {
            "id": org.id,
            "name": org.name,
            "kind": org.kind,
            "verification_status": org.verification_status,
        },
        "submissions": [
            {
                "id": r.id,
                "registration_ref": r.registration_ref,
                "document_notes": r.document_notes,
                "status": r.status,
                "review_note": r.review_note,
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
                "evidence_url": create_signed_private_url("organization-verification-private", r.evidence_object_path, 300)
                if r.evidence_object_path
                else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/{org_id}/members/invite", status_code=201)
def invite_org_member(
    org_id: str,
    payload: MemberInviteRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    org, mem = _get_org_and_membership(org_id, user.id, db)
    active_roles = set(get_active_role_names(db, user.id))
    needed_admin = "institution_admin" if org.kind == "institution" else "employer_admin"
    if mem.status != "active" or mem.role != needed_admin or needed_admin not in active_roles:
        raise HTTPException(403, f"Only an active {needed_admin} can invite team members.")

    target_email = payload.email.lower().strip()
    if domain_err := validate_role_email(target_email, org.kind):
        raise HTTPException(422, domain_err)

    target_user = db.query(Profile).filter_by(email=target_email).first()
    if not target_user:
        raise HTTPException(404, "Target user must sign up on MHAstry™ first before being added to an organization.")

    allowed_member_roles = {"institution_admin"} if org.kind == "institution" else {"recruiter", "employer_admin"}
    target_role = payload.role if payload.role in allowed_member_roles else ("institution_admin" if org.kind == "institution" else "recruiter")

    existing = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=target_user.id).first()
    if existing:
        existing.role = target_role
        if existing.status == "rejected":
            existing.status = "pending"
        db.commit()
        return {"id": existing.id, "role": existing.role, "status": existing.status, "email": target_user.email}

    new_mem = OrganizationMember(
        organization_id=org.id,
        user_id=target_user.id,
        role=target_role,
        status="pending",
    )
    db.add(new_mem)
    if not db.query(AccountRoleRequest).filter_by(user_id=target_user.id, requested_role=target_role, status="pending").first():
        db.add(
            AccountRoleRequest(
                user_id=target_user.id,
                requested_role=target_role,
                organization_id=org.id,
                status="pending",
                applicant_note=f"Invited by {user.email} to {org.name}",
            )
        )
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_member_invited",
            resource_type="organization",
            resource_id=org.id,
            detail={"target_email": target_email, "role": target_role},
        )
    )
    db.commit()
    return {"id": new_mem.id, "role": new_mem.role, "status": new_mem.status, "email": target_user.email}


@router.patch("/{org_id}/members/{member_id}")
def update_org_member(
    org_id: str,
    member_id: str,
    payload: MemberUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    org, my_mem = _get_org_and_membership(org_id, user.id, db)
    active_roles = set(get_active_role_names(db, user.id))
    needed_admin = "institution_admin" if org.kind == "institution" else "employer_admin"
    if my_mem.status != "active" or my_mem.role != needed_admin or needed_admin not in active_roles:
        raise HTTPException(403, f"Only an active {needed_admin} can update team permissions.")

    target = db.get(OrganizationMember, member_id)
    if not target or target.organization_id != org.id:
        raise HTTPException(404, "Organization member not found.")

    if payload.role is not None:
        allowed_roles = {"institution_admin"} if org.kind == "institution" else {"recruiter", "employer_admin"}
        if payload.role not in allowed_roles:
            raise HTTPException(422, f"Invalid organization role '{payload.role}'.")
        target.role = payload.role
    if payload.status is not None:
        if payload.status not in {"active", "pending", "rejected", "suspended"}:
            raise HTTPException(422, "Invalid member status.")
        if target.user_id == user.id and payload.status != "active":
            raise HTTPException(400, "Cannot deactivate your own admin membership.")
        target.status = payload.status

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="organization_member_updated",
            resource_type="organization_member",
            resource_id=target.id,
            detail={"role": target.role, "status": target.status},
        )
    )
    db.commit()
    return {"id": target.id, "role": target.role, "status": target.status}
