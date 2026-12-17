from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.v1.auth import _serialize_user
from app.auth.dependencies import (
    get_active_role_names,
    get_current_user,
    serialize_user_roles,
)
from app.core.database import get_db
from app.core.security import validate_role_email
from app.models.entities import AccountRoleRequest, AuditLog, Organization, Profile
from app.schemas.payloads import RoleRequestCreate

router = APIRouter(tags=["users-and-roles"])

ALLOWED_REQUESTABLE_ROLES = {
    "recruiter": "recruiter",
    "employer": "employer_admin",
    "employer_admin": "employer_admin",
    "company_admin": "employer_admin",
    "institution": "institution_admin",
    "institution_admin": "institution_admin",
}


@router.get("/users/me")
def get_users_me(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user(db, user)


@router.get("/users/me/roles")
def get_users_me_roles(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "active_roles": get_active_role_names(db, user.id),
        "roles": serialize_user_roles(db, user.id),
    }


@router.get("/roles/requests/me")
def list_my_role_requests(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(AccountRoleRequest)
        .filter_by(user_id=user.id)
        .order_by(AccountRoleRequest.created_at.desc())
        .all()
    )
    out = []
    for r in rows:
        org = db.get(Organization, r.organization_id) if r.organization_id else None
        out.append({
            "id": r.id,
            "requested_role": r.requested_role,
            "organization_id": r.organization_id,
            "organization_name": org.name if org else None,
            "status": r.status,
            "applicant_note": r.applicant_note,
            "review_note": r.review_note,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "created_at": r.created_at.isoformat(),
        })
    return out


@router.post("/roles/requests", status_code=201)
def create_role_request(payload: RoleRequestCreate, user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    normalized_role = ALLOWED_REQUESTABLE_ROLES.get(payload.requested_role.strip().lower())
    if not normalized_role:
        raise HTTPException(422, "Invalid or restricted role request. Allowed: recruiter, employer_admin, institution_admin.")

    domain_role = {
        "employer_admin": "employer",
        "institution_admin": "institution",
    }.get(normalized_role, normalized_role)
    if domain_err := validate_role_email(user.email, domain_role):
        raise HTTPException(422, domain_err)

    existing_active = [r for r in get_active_role_names(db, user.id) if r == normalized_role]
    if existing_active:
        raise HTTPException(409, f"You already have the active '{normalized_role}' role.")

    existing_pending = (
        db.query(AccountRoleRequest)
        .filter_by(user_id=user.id, requested_role=normalized_role, status="pending")
        .first()
    )
    if existing_pending:
        return {
            "id": existing_pending.id,
            "requested_role": existing_pending.requested_role,
            "status": existing_pending.status,
        }

    org_id = payload.organization_id
    if org_id and not db.get(Organization, org_id):
        raise HTTPException(404, "Target organization not found.")

    row = AccountRoleRequest(
        user_id=user.id,
        requested_role=normalized_role,
        organization_id=org_id,
        status="pending",
        applicant_note=(payload.applicant_note or "").strip() or None,
    )
    db.add(row)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="role_request_submitted",
            resource_type="account_role_request",
            resource_id=row.id,
            detail={"requested_role": normalized_role},
        )
    )
    db.commit()
    return {
        "id": row.id,
        "requested_role": row.requested_role,
        "organization_id": row.organization_id,
        "status": row.status,
    }
