from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.auth.dependencies import (
    get_active_role_names,
    get_current_user,
    get_optional_user,
    resolve_primary_account_type,
    serialize_profile_verification_summary,
    serialize_user_roles,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limit
from app.core.security import create_access_token, hash_password, is_personal_email_domain, validate_role_email, verify_password
from app.integrations.email import send_transactional_email
from app.integrations.email_templates import verification_email, welcome_email
from app.integrations.supabase_client import (
    confirm_supabase_auth_email,
    create_supabase_auth_user,
    delete_supabase_auth_user,
    sign_in_supabase_with_password,
    supabase_admin_configured,
    update_supabase_auth_password,
    verify_supabase_access_token,
)
from app.models.entities import (
    AccountRoleRequest,
    AuditLog,
    EmailVerification,
    Organization,
    OrganizationMember,
    OrganizationVerification,
    Profile,
    Role,
    StudentProfile,
    UserConsent,
    UserRole,
)
from app.schemas.payloads import (
    ForgotPasswordRequest,
    LoginRequest,
    OAuthExchangeRequest,
    ResetPasswordRequest,
    SendOtpRequest,
    SignupRequest,
    VerifyEmailRequest,
)

router = APIRouter(prefix="/auth", tags=["auth"])

REQUESTED_ROLE_MAP = {
    "recruiter": "recruiter",
    "employer": "employer_admin",
    "employer_admin": "employer_admin",
    "company_admin": "employer_admin",
    "institution": "institution_admin",
    "institution_admin": "institution_admin",
}


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="sb-access-token",
        value=token,
        max_age=settings.jwt_expire_minutes * 60,
        httponly=True,
        secure=settings.app_env.lower() == "production",
        samesite="lax",
        path="/",
    )


OTP_TTL_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60


def _expose_dev_code(delivery: dict) -> bool:
    """Return OTP in API responses only when explicitly enabled for local development."""
    return settings.app_env == "development" and settings.expose_dev_otp


def _issue_otp(db: Session, user: Profile, purpose: str = "verify_email") -> tuple[str, dict]:
    now = datetime.now(timezone.utc)
    latest = (
        db.query(EmailVerification)
        .filter_by(user_id=user.id, purpose=purpose)
        .order_by(EmailVerification.created_at.desc())
        .first()
    )
    if latest:
        last_created = latest.created_at if latest.created_at.tzinfo else latest.created_at.replace(tzinfo=timezone.utc)
        if (now - last_created).total_seconds() < OTP_RESEND_COOLDOWN_SECONDS:
            wait = int(OTP_RESEND_COOLDOWN_SECONDS - (now - last_created).total_seconds())
            raise HTTPException(429, f"Please wait {wait}s before requesting a new code.")
        # Invalidate all previously issued, unconsumed codes for this purpose
        for old in db.query(EmailVerification).filter_by(user_id=user.id, purpose=purpose, consumed_at=None).all():
            old.consumed_at = now

    code = f"{secrets.randbelow(900000) + 100000}"
    code_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()
    db.add(EmailVerification(
        user_id=user.id,
        email=user.email,
        code_hash=code_hash,
        purpose=purpose,
        attempts=0,
        expires_at=now + timedelta(minutes=OTP_TTL_MINUTES),
    ))
    db.flush()
    subject, html_body, text_body = verification_email(code, purpose, settings.primary_web_origin)
    delivery = send_transactional_email(
        to_email=user.email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        db=db,
        user_id=user.id,
        category="verification" if purpose == "verify_email" else "password_reset",
        idempotency_key=f"otp-{purpose}-{user.id}-{now.timestamp()}",
    )
    return code, delivery


def _check_otp(db: Session, user: Profile, code: str, purpose: str) -> EmailVerification:
    """Validate an OTP: existence, attempt limit, expiry, hash match. Consumes on success."""
    now = datetime.now(timezone.utc)
    rec = (
        db.query(EmailVerification)
        .filter_by(user_id=user.id, purpose=purpose, consumed_at=None)
        .order_by(EmailVerification.created_at.desc())
        .first()
    )
    if not rec:
        raise HTTPException(400, "Request a verification code first.")
    exp = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=timezone.utc)
    if exp < now:
        raise HTTPException(400, "This code has expired. Request a new one.")
    if rec.attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(429, "Too many incorrect attempts. Request a new code.")
    code_hash = hashlib.sha256(code.strip().encode("utf-8")).hexdigest()
    import hmac as _hmac
    if not _hmac.compare_digest(rec.code_hash, code_hash):
        rec.attempts += 1
        db.commit()
        remaining = OTP_MAX_ATTEMPTS - rec.attempts
        raise HTTPException(400, f"Invalid code. {remaining} attempt{'s' if remaining != 1 else ''} remaining.")
    rec.consumed_at = now  # atomic consume — reuse impossible
    return rec


def _serialize_user(db: Session, user: Profile) -> dict:
    roles = serialize_user_roles(db, user.id)
    active_roles = get_active_role_names(db, user.id)
    primary_type = resolve_primary_account_type(db, user)
    pending_reqs = (
        db.query(AccountRoleRequest)
        .filter_by(user_id=user.id)
        .order_by(AccountRoleRequest.created_at.desc())
        .all()
    )
    return {
        "id": user.id,
        "email": user.email,
        "phone": user.phone,
        "full_name": user.full_name,
        "account_type": primary_type,
        "email_verified": user.email_verified,
        "active_roles": active_roles,
        "roles": roles,
        "pending_role_requests": [
            {
                "id": r.id,
                "requested_role": r.requested_role,
                "status": r.status,
                "organization_id": r.organization_id,
                "review_note": r.review_note,
                "created_at": r.created_at.isoformat(),
            }
            for r in pending_reqs
        ],
        "profile_verification": serialize_profile_verification_summary(db, user.id),
    }


def _ensure_student_baseline(db: Session, user: Profile) -> None:
    student_role = db.query(Role).filter_by(name="student").first()
    if student_role and not db.query(UserRole).filter_by(user_id=user.id, role_id=student_role.id).first():
        db.add(UserRole(user_id=user.id, role_id=student_role.id, status="active"))
    if not db.get(StudentProfile, user.id):
        db.add(StudentProfile(user_id=user.id, onboarding_completed=False, onboarding_step=1))


@router.post("/signup", status_code=201)
@limit("5/minute")
def signup(payload: SignupRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    if db.query(Profile).filter_by(email=email).first():
        raise HTTPException(409, "An account with this email already exists.")
    if payload.account_type in {"admin", "super_admin", "platform_admin"}:
        raise HTTPException(403, "Admin accounts cannot be self-registered.")
    if payload.account_type not in {"student", "recruiter", "employer", "employer_admin", "company_admin", "institution", "institution_admin"}:
        raise HTTPException(422, "Invalid account type.")

    normalized_domain_role = {
        "employer_admin": "employer",
        "company_admin": "employer",
        "institution_admin": "institution",
    }.get(payload.account_type, payload.account_type)
    if domain_err := validate_role_email(email, normalized_domain_role):
        raise HTTPException(422, domain_err)
    if not payload.accepted_terms:
        raise HTTPException(422, "You must accept the Privacy Policy and Terms of Service.")
    if payload.is_minor and not payload.guardian_email:
        raise HTTPException(422, "Guardian email is required for parental consent under DPDP rules.")

    requested_role = REQUESTED_ROLE_MAP.get(payload.account_type)
    supa_managed = supabase_admin_configured()
    supa_uid = create_supabase_auth_user(
        email=email,
        password=payload.password,
        full_name=payload.full_name.strip(),
        account_type="student",
        email_confirm=False,
        requested_role=requested_role,
    )
    if supa_managed and not supa_uid:
        raise HTTPException(
            status_code=502,
            detail="Supabase could not create this account. No standalone profile was saved.",
        )

    user = db.get(Profile, supa_uid) if supa_uid else None
    stored_hash = None if supa_managed else hash_password(payload.password)
    if user:
        if stored_hash is not None:
            user.password_hash = stored_hash
        user.full_name = payload.full_name.strip()
        user.phone = payload.phone
        user.account_type = "student"
        user.email_verified = False
        user.is_minor = payload.is_minor
        user.guardian_email = payload.guardian_email
    else:
        user_kwargs: dict = dict(
            email=email,
            password_hash=stored_hash,
            full_name=payload.full_name.strip(),
            phone=payload.phone,
            account_type="student",
            email_verified=False,
            is_minor=payload.is_minor,
            guardian_email=payload.guardian_email,
        )
        if supa_uid:
            user_kwargs["id"] = supa_uid
        user = Profile(**user_kwargs)
        db.add(user)
    db.flush()

    # Security invariant: every new user initially gets only active 'student' role.
    _ensure_student_baseline(db, user)

    ip = request.client.host if request.client else None
    db.add(UserConsent(user_id=user.id, consent_type="privacy_policy", granted=True, ip_address=ip))
    db.add(UserConsent(user_id=user.id, consent_type="terms_of_service", granted=True, ip_address=ip))
    if payload.is_minor:
        db.add(UserConsent(user_id=user.id, consent_type="parental_consent", granted=True, ip_address=ip))

    if requested_role:
        org_id: str | None = None
        if payload.organization_name and payload.organization_name.strip():
            org_name = payload.organization_name.strip()
            org_base = re.sub(r"[^a-z0-9]+", "-", org_name.lower()).strip("-")[:40] or "org"
            slug = f"{org_base}-{secrets.token_hex(3)}"
            org = Organization(
                kind="institution" if requested_role == "institution_admin" else "employer",
                name=org_name,
                legal_name=org_name,
                slug=slug,
                website=payload.organization_website,
                official_email=email,
                verification_status="pending",
                created_by=user.id,
            )
            db.add(org)
            db.flush()
            org_id = org.id
            org_membership = db.query(OrganizationMember).filter_by(
                organization_id=org.id,
                user_id=user.id,
            ).first()
            if org_membership:
                org_membership.role = requested_role
                org_membership.status = "pending"
            else:
                db.add(OrganizationMember(
                    organization_id=org.id,
                    user_id=user.id,
                    role=requested_role,
                    status="pending",
                ))
            db.add(OrganizationVerification(
                organization_id=org.id,
                submitted_by=user.id,
                registration_ref=payload.registration_ref,
                status="pending",
            ))

        existing_req = (
            db.query(AccountRoleRequest)
            .filter_by(user_id=user.id, requested_role=requested_role, status="pending")
            .first()
        )
        if existing_req:
            if org_id and not existing_req.organization_id:
                existing_req.organization_id = org_id
        else:
            db.add(
                AccountRoleRequest(
                    user_id=user.id,
                    requested_role=requested_role,
                    organization_id=org_id,
                    status="pending",
                )
            )

    dev_code, delivery = _issue_otp(db, user, "verify_email")
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="user_signup",
            resource_type="profile",
            resource_id=user.id,
            detail={"initial_role": "student", "requested_role": requested_role},
        )
    )
    db.commit()

    token = create_access_token(user.id, "student")
    _set_auth_cookie(response, token)
    return {
        "access_token": token,
        "user": _serialize_user(db, user),
        "email_sent": bool(delivery.get("sent")),
        "development_code": dev_code if _expose_dev_code(delivery) else None,
        "message": "Account created. Verify your email address to continue.",
    }


@router.post("/login")
@limit("10/minute")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(Profile).filter_by(email=email).first()
    supa_sess: dict[str, str] | None = None

    if supabase_admin_configured():
        supa_sess = sign_in_supabase_with_password(email, payload.password)
        if not supa_sess:
            # Verify against local hash before revealing verification status or syncing legacy accounts.
            local_ok = bool(user and user.password_hash and verify_password(payload.password, user.password_hash))
            if not local_ok:
                raise HTTPException(401, "Invalid email or password.")
            if not user.email_verified:
                raise HTTPException(403, "Verify your email address first before signing in.")
            # Self-heal legacy / pre-migration accounts into Supabase Auth
            create_supabase_auth_user(
                email=user.email,
                password=payload.password,
                full_name=user.full_name,
                account_type=resolve_primary_account_type(db, user),
                email_confirm=True,
                user_id=user.id,
            )
            confirm_supabase_auth_email(user.id)
            update_supabase_auth_password(user.id, payload.password)
            supa_sess = sign_in_supabase_with_password(user.email, payload.password)
        if not user and supa_sess and supa_sess.get("user_id"):
            user = db.get(Profile, supa_sess["user_id"]) or db.query(Profile).filter_by(email=email).first()
        if not user:
            raise HTTPException(401, "Account profile not found.")
        if not user.email_verified:
            raise HTTPException(403, "Verify your email address first before signing in.")
    else:
        if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
            raise HTTPException(401, "Invalid email or password.")
        if not user.email_verified:
            raise HTTPException(403, "Verify your email address first before signing in.")

    if user.status != "active":
        raise HTTPException(403, "Account is suspended or deleted.")

    _ensure_student_baseline(db, user)
    primary_type = resolve_primary_account_type(db, user)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="user_login",
            resource_type="profile",
            resource_id=user.id,
            detail={"supabase_session": bool(supa_sess), "active_role": primary_type},
        )
    )
    db.commit()

    token = create_access_token(user.id, primary_type)
    _set_auth_cookie(response, token)
    return {
        "access_token": token,
        "user": _serialize_user(db, user),
        "supabase_session": (
            {"access_token": supa_sess["access_token"], "refresh_token": supa_sess["refresh_token"]}
            if supa_sess
            else None
        ),
    }


@router.post("/oauth/exchange")
@limit("10/minute")
def oauth_exchange(payload: OAuthExchangeRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    verified = verify_supabase_access_token(payload.access_token)
    if not verified:
        raise HTTPException(401, "Invalid or expired OAuth session token from Supabase.")

    supa_uid = verified["id"]
    email = verified["email"]
    full_name = verified["full_name"] or email.split("@")[0]

    user = db.get(Profile, supa_uid) or db.query(Profile).filter_by(email=email).first()
    if user and user.status != "active":
        raise HTTPException(403, "Account is suspended or deleted.")

    has_profile_setup = bool(
        user
        and (
            db.query(StudentProfile).filter_by(user_id=user.id).first() is not None
            or db.query(OrganizationMember).filter_by(user_id=user.id).first() is not None
            or "admin" in get_active_role_names(db, user.id)
        )
    )

    is_new_user = not has_profile_setup
    if is_new_user:
        if payload.account_type in {"admin", "super_admin", "platform_admin"}:
            raise HTTPException(403, "Admin accounts cannot be self-registered via OAuth.")
        requested_role = REQUESTED_ROLE_MAP.get(payload.account_type)
        domain_role = {
            "employer_admin": "employer",
            "institution_admin": "institution",
        }.get(requested_role or "student", requested_role or "student")
        if domain_err := validate_role_email(email, domain_role):
            if user:
                db.query(UserRole).filter_by(user_id=user.id).delete()
                db.delete(user)
                db.commit()
            delete_supabase_auth_user(supa_uid)
            raise HTTPException(422, domain_err)

        if not payload.accepted_terms:
            delete_supabase_auth_user(supa_uid)
            raise HTTPException(422, "Privacy Policy and Terms consent is required.")

        if not user:
            user = Profile(
                id=supa_uid,
                email=email,
                password_hash=None,
                full_name=full_name,
                account_type="student",
                email_verified=bool(verified["email_confirmed"]),
            )
            db.add(user)
        else:
            user.account_type = "student"
            user.full_name = user.full_name or full_name
            if verified["email_confirmed"]:
                user.email_verified = True
        db.flush()

        _ensure_student_baseline(db, user)

        ip = request.client.host if request.client else None
        if not db.query(UserConsent).filter_by(user_id=user.id, consent_type="privacy_policy").first():
            db.add(UserConsent(user_id=user.id, consent_type="privacy_policy", granted=payload.accepted_terms, ip_address=ip))
            db.add(UserConsent(user_id=user.id, consent_type="terms_of_service", granted=payload.accepted_terms, ip_address=ip))

        if requested_role:
            org_id: str | None = None
            if payload.organization_name and payload.organization_name.strip():
                org_name = payload.organization_name.strip()
                org_base = re.sub(r"[^a-z0-9]+", "-", org_name.lower()).strip("-")[:40] or "org"
                slug = f"{org_base}-{secrets.token_hex(3)}"
                org = Organization(
                    kind="institution" if requested_role == "institution_admin" else "employer",
                    name=org_name,
                    legal_name=org_name,
                    slug=slug,
                    website=payload.organization_website,
                    official_email=email,
                    verification_status="pending",
                    created_by=user.id,
                )
                db.add(org)
                db.flush()
                org_id = org.id
                existing_om = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=user.id).first()
                if existing_om:
                    existing_om.role = requested_role
                    existing_om.status = "pending"
                else:
                    db.add(OrganizationMember(organization_id=org.id, user_id=user.id, role=requested_role, status="pending"))
                db.add(OrganizationVerification(organization_id=org.id, submitted_by=user.id, status="pending"))

            if not db.query(AccountRoleRequest).filter_by(user_id=user.id, requested_role=requested_role, status="pending").first():
                db.add(AccountRoleRequest(user_id=user.id, requested_role=requested_role, organization_id=org_id, status="pending"))

        db.add(AuditLog(actor_user_id=user.id, action="user_oauth_signup", resource_type="profile", resource_id=user.id, detail={"requested_role": requested_role}))
        db.commit()
    else:
        assert user is not None
        if verified["email_confirmed"] and not user.email_verified:
            user.email_verified = True
            db.commit()
            confirm_supabase_auth_email(user.id)

    assert user is not None
    primary_type = resolve_primary_account_type(db, user)
    token = create_access_token(user.id, primary_type)
    _set_auth_cookie(response, token)
    return {"access_token": token, "user": _serialize_user(db, user), "is_new_user": is_new_user}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("sb-access-token", path="/")
    response.delete_cookie("mastry_token", path="/")
    return {"message": "Signed out."}


@router.get("/me")
def me(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user(db, user)


@router.get("/session")
def auth_session(user: Profile | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    """Return 200 cleanly during initial frontend hydration without logged-out 401 noise."""
    if not user:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": _serialize_user(db, user)}


@router.post("/otp/send")
@limit("5/minute")
def send_otp(
    request: Request,
    payload: SendOtpRequest | None = None,
    user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    target_user = user
    if target_user is None and payload and payload.email:
        target_user = db.query(Profile).filter_by(email=payload.email.lower().strip()).first()
        if not target_user:
            raise HTTPException(404, "No account found with this email address.")
    if target_user is None:
        raise HTTPException(401, "Authentication or email address is required.")

    if target_user.email_verified:
        return {
            "already_verified": True,
            "email_verified": True,
            "message": "Email address is already verified.",
            "email": target_user.email,
            "email_sent": False,
            "development_code": None,
        }

    code, delivery = _issue_otp(db, target_user, "verify_email")
    db.commit()
    return {
        "message": f"Verification code sent to {target_user.email}." if delivery.get("sent") else "Verification code generated.",
        "email": target_user.email,
        "email_sent": bool(delivery.get("sent")),
        "development_code": code if _expose_dev_code(delivery) else None,
    }


@router.post("/otp/verify")
@limit("10/minute")
def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    response: Response,
    user: Profile | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    target_user = user
    if target_user is None and payload.email:
        target_user = db.query(Profile).filter_by(email=payload.email.lower().strip()).first()
        if not target_user:
            raise HTTPException(404, "No account found with this email address.")
    if target_user is None:
        raise HTTPException(401, "Authentication or email address is required.")

    if target_user.email_verified:
        primary_type = resolve_primary_account_type(db, target_user)
        token = create_access_token(target_user.id, primary_type)
        _set_auth_cookie(response, token)
        return {
            "email_verified": True,
            "access_token": token,
            "user": _serialize_user(db, target_user),
            "message": "Email already verified.",
        }
    _check_otp(db, target_user, payload.code, "verify_email")
    target_user.email_verified = True

    # Activate verified-domain recruiter role & organization upon professional email OTP confirmation
    if not is_personal_email_domain(target_user.email):
        rec_reqs = (
            db.query(AccountRoleRequest)
            .filter_by(user_id=target_user.id, requested_role="recruiter", status="pending")
            .all()
        )
        if rec_reqs:
            rec_role = db.query(Role).filter_by(name="recruiter").first()
            if rec_role and not db.query(UserRole).filter_by(user_id=target_user.id, role_id=rec_role.id).first():
                db.add(UserRole(user_id=target_user.id, role_id=rec_role.id, status="active"))
            elif rec_role:
                db.query(UserRole).filter_by(user_id=target_user.id, role_id=rec_role.id).update({"status": "active"})
            now_ts = datetime.now(timezone.utc)
            for req in rec_reqs:
                req.status = "approved"
                req.reviewed_at = now_ts
                req.review_note = "Verified via professional company email OTP"
                if req.organization_id:
                    org = db.get(Organization, req.organization_id)
                    if org:
                        org.verification_status = "verified"
                    db.query(OrganizationMember).filter_by(
                        organization_id=req.organization_id, user_id=target_user.id
                    ).update({"status": "active", "role": "recruiter"})

    db.commit()
    confirm_supabase_auth_email(target_user.id)
    subj, html, text = welcome_email(target_user.full_name, settings.primary_web_origin)
    send_transactional_email(target_user.email, subj, html, text, db=db, user_id=target_user.id, category="transactional", idempotency_key=f"welcome-{target_user.id}", background=True)
    db.commit()
    primary_type = resolve_primary_account_type(db, target_user)
    token = create_access_token(target_user.id, primary_type)
    _set_auth_cookie(response, token)
    return {
        "email_verified": True,
        "access_token": token,
        "user": _serialize_user(db, target_user),
    }


@router.post("/forgot-password")
@limit("5/minute")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(Profile).filter_by(email=payload.email.lower().strip()).first()
    code, delivery = None, {"sent": False}
    if user:
        try:
            code, delivery = _issue_otp(db, user, "reset_password")
            db.commit()
        except HTTPException:
            db.rollback()  # cooldown etc. — still return the generic response
    return {
        "message": "If an account exists, a reset code was issued.",
        "email_sent": bool(delivery.get("sent")),
        "development_code": code if (code and _expose_dev_code(delivery)) else None,
    }


@router.post("/reset-password")
@limit("10/minute")
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(Profile).filter_by(email=payload.email.lower().strip()).first()
    if not user:
        raise HTTPException(404, "Account not found.")
    _check_otp(db, user, payload.code, "reset_password")
    if not supabase_admin_configured():
        user.password_hash = hash_password(payload.new_password)
    db.commit()
    update_supabase_auth_password(user.id, payload.new_password)
    return {"message": "Password reset successfully."}
