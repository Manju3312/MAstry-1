from __future__ import annotations

from fastapi import Cookie, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.entities import Organization, OrganizationMember, Profile, Role, UserRole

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
    try:
        payload = decode_access_token(token)
    except Exception as exc:
        raise HTTPException(401, "Invalid or expired session token.") from exc

    user = db.get(Profile, payload.get("sub"))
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
        return None


def serialize_user_roles(db: Session, user_id: str) -> list[dict]:
    roles_out: list[dict] = []
    u_roles = db.query(UserRole).filter_by(user_id=user_id).all()
    org_members = db.query(OrganizationMember).filter_by(user_id=user_id).all()

    if org_members:
        for om in org_members:
            org = db.get(Organization, om.organization_id)
            roles_out.append({
                "role": om.role if om.role != "tpo" else "institution_admin",
                "status": om.status if (org and org.verification_status == "verified") else "pending",
                "organization_id": om.organization_id,
                "organization_name": org.name if org else None,
                "organization_status": org.verification_status if org else None,
            })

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
        })
    return roles_out


def require_roles(*allowed: str, allow_pending: bool = False):
    allowed_statuses = {"active", "pending"} if allow_pending else {"active"}

    def dependency(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)) -> Profile:
        user_roles = serialize_user_roles(db, user.id)
        matching = [r for r in user_roles if r["status"] in allowed_statuses and r["role"] in allowed]
        if not matching:
            raise HTTPException(403, "You do not have permission to access this workspace.")
        return user

    return dependency


def get_member_org(user: Profile, db: Session, kind: str) -> tuple[Organization, bool]:
    memberships = db.query(OrganizationMember).filter_by(user_id=user.id).all()
    for m in memberships:
        if m.status == "rejected":
            continue
        org = db.get(Organization, m.organization_id)
        if org and org.kind == kind:
            is_verified = bool(user.email_verified and m.status == "active" and org.verification_status == "verified")
            return org, is_verified
    raise HTTPException(404, f"No {kind} organization linked to your account.")


def require_verified_org(user: Profile, db: Session, kind: str) -> Organization:
    if not user.email_verified:
        raise HTTPException(403, "Verify your official email address first.")
    memberships = db.query(OrganizationMember).filter_by(user_id=user.id, status="active").all()
    for m in memberships:
        org = db.get(Organization, m.organization_id)
        if org and org.kind == kind and org.verification_status == "verified":
            return org
    raise HTTPException(403, f"A verified {kind} organization membership is required. Submit Company Verification and wait for admin approval.")
