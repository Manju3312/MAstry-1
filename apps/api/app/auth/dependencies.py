from __future__ import annotations

from fastapi import Cookie, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_access_token
from app.integrations.supabase_client import verify_supabase_access_token
from app.models.entities import (
    AccountRoleRequest,
    Organization,
    OrganizationMember,
    Profile,
    ProfileVerification,
    Role,
    UserRole,
)

bearer = HTTPBearer(auto_error=False)


def _extract_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
    cookie_token: str | None,
) -> str | None:
    if credentials and credentials.credentials:
        return credentials.credentials
    if cookie_token:
        return cookie_token
    return request.cookies.get("mastry_token")


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    sb_access_token: str | None = Cookie(default=None, alias="sb-access-token"),
    db: Session = Depends(get_db),
) -> Profile:
    token = _extract_token(request, credentials, sb_access_token)
    if not token:
        raise HTTPException(401, "Authentication required. Please sign in.")
    user_id: str | None = None
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
    except Exception:
        verified = verify_supabase_access_token(token)
        if verified:
            user_id = verified["id"]
        else:
            raise HTTPException(401, "Invalid or expired session token.")

    user = db.get(Profile, user_id) if user_id else None
    if not user or user.status != "active":
        raise HTTPException(401, "Account is unavailable or suspended.")
    return user


def get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    sb_access_token: str | None = Cookie(default=None, alias="sb-access-token"),
    db: Session = Depends(get_db),
) -> Profile | None:
    token = _extract_token(request, credentials, sb_access_token)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user = db.get(Profile, payload.get("sub"))
        return user if user and user.status == "active" else None
    except Exception:
        verified = verify_supabase_access_token(token)
        if verified:
            user = db.get(Profile, verified["id"])
            return user if user and user.status == "active" else None
        return None


def serialize_user_roles(db: Session, user_id: str) -> list[dict]:
    roles_out: list[dict] = []
    seen_role_keys: set[tuple[str, str | None]] = set()
    u_roles = db.query(UserRole).filter_by(user_id=user_id).all()
    org_members = db.query(OrganizationMember).filter_by(user_id=user_id).all()
    role_requests = db.query(AccountRoleRequest).filter_by(user_id=user_id).order_by(AccountRoleRequest.created_at.desc()).all()

    active_user_role_names = {
        ur.role.name for ur in u_roles if ur.role and ur.status == "active"
    }

    if org_members:
        for om in org_members:
            org = db.get(Organization, om.organization_id)
            role_name = om.role if om.role != "tpo" else "institution_admin"
            has_active_role = role_name in active_user_role_names
            effective_status = (
                "active"
                if (om.status == "active" and org and (org.verification_status == "verified" or has_active_role))
                else ("rejected" if om.status == "rejected" else "pending")
            )
            roles_out.append({
                "role": role_name,
                "status": effective_status,
                "organization_id": om.organization_id,
                "organization_name": org.name if org else None,
                "organization_status": org.verification_status if org else None,
                "member_status": om.status,
            })
            seen_role_keys.add((role_name, om.organization_id))

    for ur in u_roles:
        role_row = db.get(Role, ur.role_id)
        if not role_row:
            continue
        if role_row.name in {"recruiter", "employer_admin", "institution_admin"} and org_members:
            continue
        roles_out.append({
            "role": role_row.name,
            "status": ur.status,
            "organization_id": None,
            "organization_name": None,
            "organization_status": None,
            "member_status": None,
        })
        seen_role_keys.add((role_row.name, None))

    for req in role_requests:
        if req.status != "pending":
            continue
        if (req.requested_role, req.organization_id) in seen_role_keys:
            continue
        if any(r["role"] == req.requested_role and r["status"] == "pending" for r in roles_out):
            continue
        org = db.get(Organization, req.organization_id) if req.organization_id else None
        roles_out.append({
            "role": req.requested_role,
            "status": "pending",
            "organization_id": req.organization_id,
            "organization_name": org.name if org else None,
            "organization_status": org.verification_status if org else None,
            "member_status": None,
        })
    return roles_out


def get_active_role_names(db: Session, user_id: str) -> list[str]:
    roles = serialize_user_roles(db, user_id)
    out: list[str] = []
    for r in roles:
        if r["status"] == "active" and r["role"] not in out:
            out.append(r["role"])
    if not out:
        out.append("student")
    return out


def resolve_primary_account_type(db: Session, user: Profile) -> str:
    active = set(get_active_role_names(db, user.id))
    if "admin" in active or "platform_admin" in active:
        return "admin"
    if "institution_admin" in active:
        return "institution"
    if "employer_admin" in active:
        return "employer"
    if "recruiter" in active:
        return "recruiter"
    return "student"


def serialize_profile_verification_summary(db: Session, user_id: str) -> dict:
    latest = (
        db.query(ProfileVerification)
        .filter_by(user_id=user_id)
        .order_by(ProfileVerification.created_at.desc())
        .first()
    )
    verified_row = (
        db.query(ProfileVerification)
        .filter_by(user_id=user_id, status="verified")
        .order_by(ProfileVerification.created_at.desc())
        .first()
    )
    return {
        "student_verified": verified_row is not None,
        "status": latest.status if latest else "not_submitted",
        "verification_kind": latest.verification_kind if latest else None,
        "verification_method": latest.verification_method if latest else None,
        "review_notes": latest.review_notes if latest else None,
        "reviewed_at": latest.reviewed_at.isoformat() if (latest and latest.reviewed_at) else None,
    }


def require_roles(*allowed: str, allow_pending: bool = False):
    allowed_set = set(allowed)
    if "admin" in allowed_set:
        allowed_set.add("platform_admin")
    allowed_statuses = {"active", "pending"} if allow_pending else {"active"}

    def dependency(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)) -> Profile:
        user_roles = serialize_user_roles(db, user.id)
        matching = [r for r in user_roles if r["status"] in allowed_statuses and r["role"] in allowed_set]
        if not matching:
            raise HTTPException(403, "You do not have permission to access this workspace.")
        return user

    return dependency


def get_member_org(user: Profile, db: Session, kind: str) -> tuple[Organization, bool]:
    memberships = db.query(OrganizationMember).filter_by(user_id=user.id).all()
    active_roles = set(get_active_role_names(db, user.id))
    needed_roles = {"institution_admin"} if kind == "institution" else {"recruiter", "employer_admin"}
    for m in memberships:
        if m.status == "rejected":
            continue
        org = db.get(Organization, m.organization_id)
        if org and org.kind == kind:
            is_verified = bool(
                user.email_verified
                and m.status == "active"
                and org.verification_status == "verified"
                and (active_roles & needed_roles)
            )
            return org, is_verified
    raise HTTPException(404, f"No {kind} organization linked to your account.")


def require_verified_org(user: Profile, db: Session, kind: str, require_admin: bool = False) -> Organization:
    if not user.email_verified:
        raise HTTPException(403, "Verify your official email address first.")
    active_roles = set(get_active_role_names(db, user.id))
    needed = {"institution_admin"} if kind == "institution" else ({"employer_admin"} if require_admin else {"recruiter", "employer_admin"})
    if not (active_roles & needed):
        raise HTTPException(403, "Your elevated role request is still pending Super Admin approval.")
    memberships = db.query(OrganizationMember).filter_by(user_id=user.id, status="active").all()
    for m in memberships:
        if require_admin and kind == "employer" and m.role != "employer_admin":
            continue
        org = db.get(Organization, m.organization_id)
        if org and org.kind == kind and org.verification_status == "verified":
            return org
    raise HTTPException(403, f"A verified {kind} organization membership is required. Submit verification and wait for admin approval.")
