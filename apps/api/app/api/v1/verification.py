from __future__ import annotations

from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, serialize_profile_verification_summary
from app.core.config import settings
from app.core.database import get_db
from app.integrations.supabase_client import create_signed_private_url, upload_private_object
from app.models.entities import AuditLog, Institution, Profile, ProfileVerification

router = APIRouter(prefix="/verification", tags=["verification"])

ALLOWED_KINDS = {"student_status", "identity", "professional_identity"}
ALLOWED_METHODS = {"institution_email", "institution_confirmation", "student_id_document", "manual_review"}
ALLOWED_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}


@router.post("/profile", status_code=201)
async def submit_profile_verification(
    verification_kind: str = Form("student_status"),
    verification_method: str = Form("student_id_document"),
    institution_id: str | None = Form(None),
    evidence: UploadFile | None = File(None),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    kind = verification_kind.strip()
    method = verification_method.strip()
    if kind not in ALLOWED_KINDS:
        raise HTTPException(422, f"Invalid verification kind. Allowed: {', '.join(sorted(ALLOWED_KINDS))}.")
    if method not in ALLOWED_METHODS:
        raise HTTPException(422, f"Invalid verification method. Allowed: {', '.join(sorted(ALLOWED_METHODS))}.")

    inst_id = (institution_id or "").strip() or None
    if inst_id and not db.get(Institution, inst_id):
        raise HTTPException(404, "Selected institution not found.")

    evidence_path: str | None = None
    if evidence is not None and evidence.filename:
        ext = Path(evidence.filename).suffix.lower()
        if ext not in ALLOWED_EXTS:
            raise HTTPException(422, "Only PDF, PNG, JPG, and WEBP verification documents are accepted.")
        raw = await evidence.read()
        if len(raw) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"File exceeds {settings.max_upload_mb}MB limit.")
        safe_name = f"{uuid4().hex}{ext}"
        evidence_path = f"{user.id}/{safe_name}"
        upload_private_object(
            "profile-verification-private",
            evidence_path,
            raw,
            evidence.content_type or "application/octet-stream",
        )
    elif method == "student_id_document":
        raise HTTPException(422, "Upload your student ID or enrolment proof document for document verification.")

    row = ProfileVerification(
        user_id=user.id,
        verification_kind=kind,
        verification_method=method,
        institution_id=inst_id,
        evidence_object_path=evidence_path,
        status="pending",
    )
    db.add(row)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="profile_verification_submitted",
            resource_type="profile_verification",
            resource_id=row.id,
            detail={"verification_kind": kind, "verification_method": method, "has_evidence": bool(evidence_path)},
        )
    )
    db.commit()
    return {
        "id": row.id,
        "verification_kind": row.verification_kind,
        "verification_method": row.verification_method,
        "status": row.status,
        "evidence_object_path": row.evidence_object_path,
        "created_at": row.created_at.isoformat(),
    }


@router.get("/profile/me")
def get_my_profile_verifications(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(ProfileVerification)
        .filter_by(user_id=user.id)
        .order_by(ProfileVerification.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "verification_kind": r.verification_kind,
            "verification_method": r.verification_method,
            "institution_id": r.institution_id,
            "status": r.status,
            "review_notes": r.review_notes,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            "evidence_url": create_signed_private_url("profile-verification-private", r.evidence_object_path, 300)
            if r.evidence_object_path
            else None,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/profile/status")
def get_my_profile_verification_status(user: Profile = Depends(get_current_user), db: Session = Depends(get_db)):
    summary = serialize_profile_verification_summary(db, user.id)
    badges: list[str] = []
    if user.email_verified:
        badges.append("Email Verified")
    if summary["student_verified"]:
        badges.append("Student Verified")
    return {
        "email_verified": user.email_verified,
        "student_verified": summary["student_verified"],
        "status": summary["status"],
        "verification_kind": summary["verification_kind"],
        "verification_method": summary["verification_method"],
        "review_notes": summary["review_notes"],
        "reviewed_at": summary["reviewed_at"],
        "badges": badges,
    }
