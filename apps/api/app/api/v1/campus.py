from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.auth.dependencies import get_member_org, require_roles, require_verified_org
from app.core.database import get_db
from app.models.entities import (
    AuditLog,
    CampusAnnouncement,
    InstitutionMember,
    Notification,
    Organization,
    OrganizationVerification,
    PlacementCampaign,
    Profile,
    StudentProfile,
    UserSkill,
)
from app.schemas.payloads import OrgVerificationRequest

router = APIRouter(prefix="/campus", tags=["campus"])


@router.get("/dashboard")
def campus_dashboard(user: Profile = Depends(require_roles("institution_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "institution")
    if not is_verified:
        return {
            "institution": {"id": org.id, "name": org.name, "city": org.city, "verification_status": org.verification_status},
            "pending_verification": True,
            "total_campaigns": 0,
            "open_campaigns": 0,
            "linked_students": 0,
            "pending_invitations": 0,
            "announcements": [],
        }
    campaigns = db.query(PlacementCampaign).filter_by(organization_id=org.id).all()
    members = db.query(InstitutionMember).filter_by(organization_id=org.id).all()
    announcements = db.query(CampusAnnouncement).filter_by(organization_id=org.id).order_by(CampusAnnouncement.created_at.desc()).all()
    return {
        "institution": {"id": org.id, "name": org.name, "city": org.city, "verification_status": org.verification_status},
        "pending_verification": False,
        "total_campaigns": len(campaigns),
        "open_campaigns": sum(1 for c in campaigns if c.status == "open"),
        "linked_students": sum(1 for m in members if m.status == "accepted" and m.consent_granted),
        "pending_invitations": sum(1 for m in members if m.status == "invited"),
        "announcements": [{"id": a.id, "title": a.title, "body": a.body, "created_at": a.created_at.isoformat()} for a in announcements],
    }


@router.post("/institution/verification", status_code=201)
def submit_institution_verification(payload: OrgVerificationRequest, user: Profile = Depends(require_roles("institution_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, _ = get_member_org(user, db, "institution")
    ov = OrganizationVerification(
        organization_id=org.id,
        submitted_by=user.id,
        registration_ref=payload.registration_ref.strip(),
        document_notes=payload.document_notes.strip(),
        status="pending",
    )
    db.add(ov)
    db.add(AuditLog(actor_user_id=user.id, action="institution_verification_submitted", resource_type="organization", resource_id=org.id))
    db.commit()
    return {"id": ov.id, "status": ov.status, "organization_status": org.verification_status}


@router.get("/students")
def campus_students(user: Profile = Depends(require_roles("institution_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "institution")
    if not is_verified:
        return []
    members = db.query(InstitutionMember).filter_by(organization_id=org.id).all()
    out = []
    for m in members:
        student_user = db.get(Profile, m.user_id)
        sp = db.get(StudentProfile, m.user_id) if (m.status == "accepted" and m.consent_granted) else None
        out.append({
            "id": m.id,
            "email": student_user.email if student_user else "",
            "full_name": student_user.full_name if (student_user and m.consent_granted) else "Pending student consent",
            "status": m.status,
            "consent_granted": m.consent_granted,
            "degree": sp.degree if sp else None,
            "branch": sp.branch if sp else None,
            "graduation_year": sp.graduation_year if sp else None,
            "cgpa": float(sp.cgpa) if sp and sp.cgpa is not None else None,
        })
    return out


@router.post("/students/invite", status_code=201)
def invite_student(email: str, student_roll: str = "", user: Profile = Depends(require_roles("institution_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "institution")
    student = db.query(Profile).filter_by(email=email.lower().strip(), account_type="student").first()
    if not student:
        raise HTTPException(404, "Student account not found.")
    existing = db.query(InstitutionMember).filter_by(organization_id=org.id, user_id=student.id).first()
    if existing:
        return {"id": existing.id, "status": existing.status}
    row = InstitutionMember(organization_id=org.id, user_id=student.id, student_roll=student_roll or None, status="invited", consent_granted=False)
    db.add(row)
    db.add(Notification(user_id=student.id, title=f"Campus invitation from {org.name}", body="Review and accept to share your student profile with your placement cell.", kind="campus", action_url="/dashboard/settings/privacy"))
    db.commit()
    return {"id": row.id, "status": row.status}


@router.get("/campaigns")
def list_campaigns(user: Profile = Depends(require_roles("institution_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "institution")
    if not is_verified:
        return []
    rows = db.query(PlacementCampaign).filter_by(organization_id=org.id).order_by(PlacementCampaign.created_at.desc()).all()
    return [{"id": c.id, "title": c.title, "role_title": c.role_title, "eligible_branches": c.eligible_branches, "min_cgpa": float(c.min_cgpa) if c.min_cgpa else None, "graduation_year": c.graduation_year, "status": c.status} for c in rows]


@router.post("/campaigns", status_code=201)
def create_campaign(title: str, role_title: str = "", graduation_year: int = 2027, min_cgpa: float = 6.5, user: Profile = Depends(require_roles("institution_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "institution")
    c = PlacementCampaign(organization_id=org.id, title=title, role_title=role_title or None, graduation_year=graduation_year, min_cgpa=min_cgpa, status="open")
    db.add(c)
    db.commit()
    return {"id": c.id, "title": c.title, "status": c.status}


@router.post("/announcements", status_code=201)
def create_announcement(title: str, body: str, user: Profile = Depends(require_roles("institution_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "institution")
    row = CampusAnnouncement(organization_id=org.id, author_id=user.id, title=title, body=body)
    db.add(row)
    db.commit()
    return {"id": row.id, "title": row.title}


@router.get("/invitations")
def student_campus_invitations(user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    rows = db.query(InstitutionMember).filter_by(user_id=user.id).all()
    out = []
    for m in rows:
        org = db.get(Organization, m.organization_id)
        out.append({
            "id": m.id,
            "organization_id": m.organization_id,
            "institution_name": org.name if org else "Institution",
            "city": org.city if org else None,
            "student_roll": m.student_roll,
            "status": m.status,
            "consent_granted": m.consent_granted,
        })
    return out


@router.post("/invitations/{invitation_id}/respond")
def respond_campus_invitation(invitation_id: str, decision: str, user: Profile = Depends(require_roles("student")), db: Session = Depends(get_db)):
    m = db.get(InstitutionMember, invitation_id)
    if not m or m.user_id != user.id:
        raise HTTPException(404, "Invitation not found.")
    if decision not in {"accept", "decline", "revoke"}:
        raise HTTPException(422, "Decision must be accept, decline, or revoke.")
    if decision == "accept":
        m.status = "accepted"
        m.consent_granted = True
    elif decision == "decline":
        m.status = "declined"
        m.consent_granted = False
    else:
        m.status = "revoked"
        m.consent_granted = False
    db.add(AuditLog(actor_user_id=user.id, action=f"campus_consent_{decision}", resource_type="institution_member", resource_id=m.id))
    db.commit()
    return {"id": m.id, "status": m.status, "consent_granted": m.consent_granted}


@router.get("/students/{member_id}")
def campus_student_detail(member_id: str, user: Profile = Depends(require_roles("institution_admin")), db: Session = Depends(get_db)):
    org = require_verified_org(user, db, "institution")
    m = db.get(InstitutionMember, member_id)
    if not m or m.organization_id != org.id:
        raise HTTPException(404, "Student membership not found.")
    student_user = db.get(Profile, m.user_id)
    if m.status != "accepted" or not m.consent_granted:
        return {
            "id": m.id,
            "status": m.status,
            "consent_granted": False,
            "email": student_user.email if student_user else "",
            "full_name": "Pending student consent",
            "notice": "Private student resumes, profile details, and applications remain protected until the student grants placement consent.",
        }
    sp = db.get(StudentProfile, m.user_id)
    skills = [us.skill.name for us in db.query(UserSkill).filter_by(user_id=m.user_id).all() if us.skill]
    return {
        "id": m.id,
        "status": m.status,
        "consent_granted": True,
        "email": student_user.email if student_user else "",
        "full_name": student_user.full_name if student_user else "",
        "student_roll": m.student_roll,
        "degree": sp.degree if sp else None,
        "branch": sp.branch if sp else None,
        "graduation_year": sp.graduation_year if sp else None,
        "cgpa": float(sp.cgpa) if sp and sp.cgpa is not None else None,
        "skills": skills,
    }


@router.get("/reports")
def campus_reports(user: Profile = Depends(require_roles("institution_admin", allow_pending=True)), db: Session = Depends(get_db)):
    org, is_verified = get_member_org(user, db, "institution")
    if not is_verified:
        return {"total_invited": 0, "consented_students": 0, "campaigns_count": 0, "branch_distribution": {}}
    members = db.query(InstitutionMember).filter_by(organization_id=org.id).all()
    campaigns = db.query(PlacementCampaign).filter_by(organization_id=org.id).all()
    consented = [m for m in members if m.status == "accepted" and m.consent_granted]
    branches: dict[str, int] = {}
    for m in consented:
        sp = db.get(StudentProfile, m.user_id)
        key = (sp.branch if sp and sp.branch else "Undeclared")
        branches[key] = branches.get(key, 0) + 1
    return {
        "total_invited": len(members),
        "consented_students": len(consented),
        "campaigns_count": len(campaigns),
        "branch_distribution": branches,
    }
