from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    desc,
)

UUIDStr = Uuid(as_uuid=False)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.schema import FetchedValue
from sqlalchemy.types import UserDefinedType
from app.core.database import Base


def uid() -> str:
    return str(uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VectorType(UserDefinedType):
    """PostgreSQL pgvector column type without a runtime pgvector dependency."""

    cache_ok = True

    def __init__(self, dimensions: int):
        self.dimensions = dimensions

    def get_col_spec(self, **_kw) -> str:
        return f"vector({self.dimensions})"


class TSVectorType(UserDefinedType):
    """PostgreSQL full-text search vector type."""

    cache_ok = True

    def get_col_spec(self, **_kw) -> str:
        return "tsvector"


# ----------------------------- IDENTITY -----------------------------
class Profile(Base):
    __tablename__ = "profiles"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(300), nullable=True)
    full_name: Mapped[str] = mapped_column(String(180), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(30))
    avatar_url: Mapped[str | None] = mapped_column(Text)
    account_type: Mapped[str] = mapped_column(String(30), default="student", nullable=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    is_minor: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    guardian_email: Mapped[str | None] = mapped_column(String(320))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)


class UserRole(Base):
    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role_id", name="uq_user_role"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    role_id: Mapped[str] = mapped_column(ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    role: Mapped["Role"] = relationship()


class AccountRoleRequest(Base):
    __tablename__ = "account_role_requests"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(UUIDStr, index=True, nullable=False)
    requested_role: Mapped[str] = mapped_column(String(40), nullable=False)
    organization_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    applicant_note: Mapped[str | None] = mapped_column(Text)
    reviewed_by: Mapped[str | None] = mapped_column(UUIDStr)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ProfileVerification(Base):
    __tablename__ = "profile_verifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(UUIDStr, index=True, nullable=False)
    verification_kind: Mapped[str] = mapped_column(String(40), nullable=False)
    verification_method: Mapped[str] = mapped_column(String(40), nullable=False)
    institution_id: Mapped[str | None] = mapped_column(ForeignKey("institutions.id", ondelete="SET NULL"))
    evidence_object_path: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    reviewed_by: Mapped[str | None] = mapped_column(UUIDStr)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_notes: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UserConsent(Base):
    __tablename__ = "user_consents"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    consent_type: Mapped[str] = mapped_column(String(60), nullable=False)
    version: Mapped[str] = mapped_column(String(30), default="2026-01")
    granted: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    ip_address: Mapped[str | None] = mapped_column(String(64))


class EmailVerification(Base):
    __tablename__ = "email_verifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(300), nullable=False)
    purpose: Mapped[str] = mapped_column(String(30), default="verify_email")
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- STUDENT -----------------------------
class Institution(Base):
    __tablename__ = "institutions"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(220), nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, nullable=False)
    city: Mapped[str | None] = mapped_column(String(120))
    state: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(80), default="India")
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    institution_id: Mapped[str | None] = mapped_column(ForeignKey("institutions.id", ondelete="SET NULL"))
    college_name: Mapped[str | None] = mapped_column(String(220))
    headline: Mapped[str | None] = mapped_column(String(220))
    bio: Mapped[str | None] = mapped_column(Text)
    degree: Mapped[str | None] = mapped_column(String(120))
    branch: Mapped[str | None] = mapped_column(String(120))
    current_year: Mapped[str | None] = mapped_column(String(40))
    current_semester: Mapped[str | None] = mapped_column(String(40))
    graduation_year: Mapped[int | None] = mapped_column(Integer)
    cgpa: Mapped[float | None] = mapped_column(Numeric(4, 2))
    has_backlogs: Mapped[bool | None] = mapped_column(Boolean)
    preferred_roles: Mapped[list] = mapped_column(JSON, default=list)
    preferred_locations: Mapped[list] = mapped_column(JSON, default=list)
    work_arrangement: Mapped[str] = mapped_column(String(24), default="any")
    experience_months: Mapped[int] = mapped_column(Integer, default=0)
    visibility: Mapped[str] = mapped_column(String(24), default="public")
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    onboarding_step: Mapped[int] = mapped_column(Integer, default=1)
    social_links: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Education(Base):
    __tablename__ = "educations"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    institution_name: Mapped[str] = mapped_column(String(220), nullable=False)
    degree: Mapped[str] = mapped_column(String(120), nullable=False)
    branch: Mapped[str | None] = mapped_column(String(120))
    start_year: Mapped[int | None] = mapped_column(Integer)
    end_year: Mapped[int | None] = mapped_column(Integer)
    grade: Mapped[str | None] = mapped_column(String(40))


class Experience(Base):
    __tablename__ = "experiences"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    company_name: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    employment_type: Mapped[str | None] = mapped_column(String(40))
    start_date: Mapped[str | None] = mapped_column(String(40))
    end_date: Mapped[str | None] = mapped_column(String(40))
    is_current: Mapped[bool] = mapped_column(Boolean, default=False)
    description: Mapped[str | None] = mapped_column(Text)


class Skill(Base):
    __tablename__ = "skills"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="General")


class UserSkill(Base):
    __tablename__ = "user_skills"
    __table_args__ = (UniqueConstraint("user_id", "skill_id", name="uq_user_skill"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[str] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    proficiency: Mapped[str] = mapped_column(String(24), default="intermediate")
    skill: Mapped["Skill"] = relationship()


class Project(Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    tech_stack: Mapped[list] = mapped_column(JSON, default=list)
    repo_url: Mapped[str | None] = mapped_column(Text)
    live_url: Mapped[str | None] = mapped_column(Text)


class Certification(Base):
    __tablename__ = "certifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    issuer: Mapped[str] = mapped_column(String(180), nullable=False)
    issued_at: Mapped[str | None] = mapped_column(String(40))
    credential_url: Mapped[str | None] = mapped_column(Text)


# ----------------------------- ORGANIZATIONS -----------------------------
class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    kind: Mapped[str] = mapped_column(String(24), nullable=False)  # employer | institution
    name: Mapped[str] = mapped_column(String(220), nullable=False)
    legal_name: Mapped[str] = mapped_column(String(220), nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, nullable=False)
    website: Mapped[str | None] = mapped_column(Text)
    official_email: Mapped[str] = mapped_column(String(320), nullable=False)
    industry: Mapped[str | None] = mapped_column(String(120))
    company_size: Mapped[str | None] = mapped_column(String(50))
    city: Mapped[str | None] = mapped_column(String(120))
    state: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    verification_status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    created_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class OrganizationMember(Base):
    __tablename__ = "organization_members"
    __table_args__ = (UniqueConstraint("organization_id", "user_id", name="uq_org_member"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="recruiter", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    organization: Mapped["Organization"] = relationship()


class OrganizationVerification(Base):
    __tablename__ = "organization_verifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    submitted_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    registration_ref: Mapped[str | None] = mapped_column(String(120))
    document_notes: Mapped[str | None] = mapped_column(Text)
    evidence_object_path: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    review_note: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- MARKETPLACE -----------------------------
class JobSource(Base):
    __tablename__ = "job_sources"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), default="native", nullable=False)
    sync_enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (
        Index("ix_jobs_active", "status", "verification_status", "work_mode", "employment_type"),
        Index("ix_jobs_fts", "search_tsv", postgresql_using="gin"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    source_id: Mapped[str | None] = mapped_column(ForeignKey("job_sources.id"))
    created_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    slug: Mapped[str] = mapped_column(String(240), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    responsibilities: Mapped[str | None] = mapped_column(Text)
    education_criteria: Mapped[str | None] = mapped_column(Text)
    experience_min_months: Mapped[int] = mapped_column(Integer, default=0)
    experience_max_months: Mapped[int | None] = mapped_column(Integer)
    salary_min: Mapped[float | None] = mapped_column(Numeric(14, 2))
    salary_max: Mapped[float | None] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(6), default="INR")
    employment_type: Mapped[str] = mapped_column(String(32), default="full_time")
    work_mode: Mapped[str] = mapped_column(String(24), default="hybrid")
    city: Mapped[str | None] = mapped_column(String(120))
    state: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(80), default="India")
    graduation_years: Mapped[list] = mapped_column(JSON, default=list)
    eligibility_rules: Mapped[dict] = mapped_column(JSON, default=dict)
    application_requirements: Mapped[dict] = mapped_column(JSON, default=dict)
    screening_questions: Mapped[list] = mapped_column(JSON, default=list)
    application_channel: Mapped[str] = mapped_column(String(24), default="native")
    external_url: Mapped[str | None] = mapped_column(Text)
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(24), default="draft")
    verification_status: Mapped[str] = mapped_column(String(24), default="pending")
    freshness_checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    embedding: Mapped[str | None] = mapped_column(VectorType(1536))
    search_tsv: Mapped[str | None] = mapped_column(TSVectorType(), server_default=FetchedValue())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    organization: Mapped["Organization"] = relationship()
    source: Mapped["JobSource | None"] = relationship()
    skills: Mapped[list["JobSkill"]] = relationship(cascade="all, delete-orphan")
    custom_questions: Mapped[list["JobApplicationQuestion"]] = relationship(
        cascade="all, delete-orphan",
        order_by="JobApplicationQuestion.display_order",
    )


class JobApplicationQuestion(Base):
    __tablename__ = "job_application_questions"
    __table_args__ = (Index("ix_job_app_questions_job_order", "job_id", "display_order"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_description: Mapped[str | None] = mapped_column(Text)
    question_type: Mapped[str] = mapped_column(String(32), default="short_answer", nullable=False)
    options: Mapped[list] = mapped_column(JSON, default=list)
    is_required: Mapped[bool] = mapped_column(Boolean, default=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class JobSkill(Base):
    __tablename__ = "job_skills"
    __table_args__ = (UniqueConstraint("job_id", "skill_name", name="uq_job_skill"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    skill_name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True)


class JobStatusHistory(Base):
    __tablename__ = "job_status_history"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    changed_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class JobVerification(Base):
    __tablename__ = "job_verifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    submitted_by: Mapped[str | None] = mapped_column(UUIDStr)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    verification_method: Mapped[str | None] = mapped_column(String(60))
    evidence_object_path: Mapped[str | None] = mapped_column(Text)


class SavedJob(Base):
    __tablename__ = "saved_jobs"
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_saved_job"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Opportunity(Base):
    __tablename__ = "opportunities"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    slug: Mapped[str] = mapped_column(String(240), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    organizer: Mapped[str] = mapped_column(String(200), nullable=False)
    mode: Mapped[str] = mapped_column(String(24), default="online")
    location: Mapped[str | None] = mapped_column(String(140))
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    apply_url: Mapped[str | None] = mapped_column(Text)
    published: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- RESUME CENTER -----------------------------
class Resume(Base):
    __tablename__ = "resumes"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_type: Mapped[str] = mapped_column(String(80), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, default="")
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    parsed_status: Mapped[str] = mapped_column(String(24), default="parsed")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ResumeFact(Base):
    __tablename__ = "resume_facts"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    resume_id: Mapped[str] = mapped_column(ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False)
    fact_type: Mapped[str] = mapped_column(String(40), nullable=False)
    fact_text: Mapped[str] = mapped_column(Text, nullable=False)
    structured_json: Mapped[dict] = mapped_column(JSON, default=dict)


class ResumeVersion(Base):
    __tablename__ = "resume_versions"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    resume_id: Mapped[str] = mapped_column(ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str | None] = mapped_column(ForeignKey("jobs.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    template_name: Mapped[str] = mapped_column(String(60), default="mastry-clean")
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    tailored_summary: Mapped[str | None] = mapped_column(Text)
    ats_score: Mapped[int] = mapped_column(Integer, default=0)
    diff_notes: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(24), default="draft")
    approved_by_student: Mapped[bool] = mapped_column(Boolean, default=False)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ResumeAnalysis(Base):
    __tablename__ = "resume_analysis"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    resume_id: Mapped[str] = mapped_column(ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    ats_score: Mapped[int] = mapped_column(Integer, nullable=False)
    matched_keywords: Mapped[list] = mapped_column(JSON, default=list)
    missing_keywords: Mapped[list] = mapped_column(JSON, default=list)
    recommendations: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- AI CAREER AGENT -----------------------------
class JobMatch(Base):
    __tablename__ = "job_matches"
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_job_match"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    match_score: Mapped[int] = mapped_column(Integer, nullable=False)
    eligibility_passed: Mapped[bool] = mapped_column(Boolean, default=True)
    eligibility_reasons: Mapped[list] = mapped_column(JSON, default=list)
    matched_skills: Mapped[list] = mapped_column(JSON, default=list)
    missing_skills: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentRun(Base):
    __tablename__ = "agent_runs"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="running")
    current_step: Mapped[str | None] = mapped_column(String(80))
    checkpoint_state: Mapped[dict] = mapped_column(JSON, default=dict)
    error_message: Mapped[str | None] = mapped_column(Text)
    token_usage: Mapped[int] = mapped_column(Integer, default=0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AgentStep(Base):
    __tablename__ = "agent_steps"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    run_id: Mapped[str] = mapped_column(ForeignKey("agent_runs.id", ondelete="CASCADE"), nullable=False)
    step_order: Mapped[int] = mapped_column(Integer, nullable=False)
    step_name: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="completed")
    summary: Mapped[str | None] = mapped_column(Text)
    output_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentApproval(Base):
    __tablename__ = "agent_approvals"
    __table_args__ = (Index("ix_agent_approvals_user_status", "user_id", "status", "created_at"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    run_id: Mapped[str] = mapped_column(ForeignKey("agent_runs.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    resume_version_id: Mapped[str | None] = mapped_column(ForeignKey("resume_versions.id", ondelete="SET NULL"))
    application_id: Mapped[str | None] = mapped_column(ForeignKey("applications.id", ondelete="SET NULL"))
    prepared_answers: Mapped[dict] = mapped_column(JSON, default=dict)
    payload_hash: Mapped[str | None] = mapped_column(String(64))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    invalidated_reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="pending")
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentToolExecution(Base):
    __tablename__ = "agent_tool_executions"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    run_id: Mapped[str] = mapped_column(ForeignKey("agent_runs.id", ondelete="CASCADE"), nullable=False)
    tool_name: Mapped[str] = mapped_column(String(100), nullable=False)
    input_json: Mapped[dict] = mapped_column(JSON, default=dict)
    output_json: Mapped[dict] = mapped_column(JSON, default=dict)
    success: Mapped[bool] = mapped_column(Boolean, default=True)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- APPLICATIONS -----------------------------
class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_application"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    resume_id: Mapped[str | None] = mapped_column(ForeignKey("resumes.id", ondelete="SET NULL"))
    resume_version_id: Mapped[str | None] = mapped_column(ForeignKey("resume_versions.id", ondelete="SET NULL"))
    application_snapshot: Mapped[dict] = mapped_column(JSON, default=dict)
    source: Mapped[str] = mapped_column(String(32), default="native")
    submission_channel: Mapped[str] = mapped_column(String(32), default="native")
    idempotency_key: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="submitted")
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reminder_sent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ApplicationAnswer(Base):
    __tablename__ = "application_answers"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False)
    question_id: Mapped[str | None] = mapped_column(ForeignKey("job_application_questions.id", ondelete="SET NULL"))
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_text_snapshot: Mapped[str | None] = mapped_column(Text)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)
    answer_json: Mapped[Any | None] = mapped_column(JSON)
    ai_assisted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationEvent(Base):
    __tablename__ = "application_events"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(32))
    new_status: Mapped[str | None] = mapped_column(String(32))
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    source: Mapped[str] = mapped_column(String(32), default="system")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationConsent(Base):
    __tablename__ = "application_consents"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    consented: Mapped[bool] = mapped_column(Boolean, default=True)
    consent_text: Mapped[str] = mapped_column(Text, nullable=False)
    consented_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- COMMUNITY & MESSAGING -----------------------------
class Community(Base):
    __tablename__ = "communities"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(180), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(80), default="Technology")
    visibility: Mapped[str] = mapped_column(String(24), default="public")
    organization_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id", ondelete="SET NULL"))
    created_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CommunityMember(Base):
    __tablename__ = "community_members"
    __table_args__ = (UniqueConstraint("community_id", "user_id", name="uq_community_member"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    community_id: Mapped[str] = mapped_column(ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    role_name: Mapped[str] = mapped_column(String(24), default="member")
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CommunityChannel(Base):
    __tablename__ = "community_channels"
    __table_args__ = (UniqueConstraint("community_id", "slug", name="uq_community_channel"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    community_id: Mapped[str] = mapped_column(ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    channel_type: Mapped[str] = mapped_column(String(24), default="text")
    description: Mapped[str | None] = mapped_column(Text)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    channel_id: Mapped[str | None] = mapped_column(ForeignKey("community_channels.id", ondelete="CASCADE"))
    conversation_id: Mapped[str | None] = mapped_column(UUIDStr)
    sender_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    parent_message_id: Mapped[str | None] = mapped_column(UUIDStr)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    poll_json: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MessageReaction(Base):
    __tablename__ = "message_reactions"
    __table_args__ = (UniqueConstraint("message_id", "user_id", "emoji", name="uq_msg_reaction"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    message_id: Mapped[str] = mapped_column(ForeignKey("messages.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    emoji: Mapped[str] = mapped_column(String(24), nullable=False)


class DirectConversation(Base):
    __tablename__ = "direct_conversations"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DirectConversationMember(Base):
    __tablename__ = "direct_conversation_members"
    __table_args__ = (UniqueConstraint("conversation_id", "user_id", name="uq_dm_member"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("direct_conversations.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)


class CommunityEvent(Base):
    __tablename__ = "community_events"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    community_id: Mapped[str] = mapped_column(ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    location: Mapped[str | None] = mapped_column(String(160))
    created_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)


class ModerationReport(Base):
    __tablename__ = "moderation_reports"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    reporter_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    target_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_id: Mapped[str] = mapped_column(UUIDStr, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="open")
    resolved_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- RECRUITMENT & INSTITUTION -----------------------------
class RecruiterInterview(Base):
    __tablename__ = "recruiter_interviews"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False)
    scheduled_by: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    meeting_link: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="scheduled")


class CandidateNote(Base):
    __tablename__ = "candidate_notes"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False)
    author_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class InstitutionMember(Base):
    __tablename__ = "institution_members"
    __table_args__ = (UniqueConstraint("organization_id", "user_id", name="uq_inst_member"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    student_roll: Mapped[str | None] = mapped_column(String(60))
    status: Mapped[str] = mapped_column(String(24), default="invited")
    consent_granted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CampusAnnouncement(Base):
    __tablename__ = "campus_announcements"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    author_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PlacementCampaign(Base):
    __tablename__ = "placement_campaigns"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    role_title: Mapped[str | None] = mapped_column(String(180))
    eligible_branches: Mapped[list] = mapped_column(JSON, default=list)
    min_cgpa: Mapped[float | None] = mapped_column(Numeric(4, 2))
    graduation_year: Mapped[int | None] = mapped_column(Integer)
    drive_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- PLATFORM, BILLING & SUPPORT -----------------------------
class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(40), default="info")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    action_url: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    email_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    in_app_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    community_mentions: Mapped[bool] = mapped_column(Boolean, default=True)
    job_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    application_updates: Mapped[bool] = mapped_column(Boolean, default=True)
    interview_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    recruiter_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    announcements: Mapped[bool] = mapped_column(Boolean, default=True)
    security_alerts: Mapped[bool] = mapped_column(Boolean, default=True)


class EmailLog(Base):
    __tablename__ = "email_logs"
    __table_args__ = (Index("ix_email_logs_user", "user_id", "created_at"), Index("ix_email_logs_idem", "idempotency_key", unique=True))
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    to_email: Mapped[str] = mapped_column(String(320), nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="transactional", nullable=False)
    subject: Mapped[str] = mapped_column(String(300), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="queued", nullable=False)  # queued|sent|failed|skipped
    provider: Mapped[str | None] = mapped_column(String(30))
    provider_message_id: Mapped[str | None] = mapped_column(String(120))
    error: Mapped[str | None] = mapped_column(Text)  # sanitized, never contains secrets/OTP
    retry_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Plan(Base):
    __tablename__ = "plans"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    audience: Mapped[str] = mapped_column(String(40), nullable=False)
    price_inr: Mapped[int] = mapped_column(Integer, default=0)
    billing_cycle: Mapped[str] = mapped_column(String(24), default="monthly")
    features_json: Mapped[list] = mapped_column(JSON, default=list)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Subscription(Base):
    __tablename__ = "subscriptions"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    organization_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id", ondelete="SET NULL"))
    plan_id: Mapped[str] = mapped_column(ForeignKey("plans.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active")
    provider_subscription_id: Mapped[str | None] = mapped_column(String(120))
    current_period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Payment(Base):
    __tablename__ = "payments"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    subscription_id: Mapped[str | None] = mapped_column(ForeignKey("subscriptions.id", ondelete="SET NULL"))
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(30), default="razorpay")
    provider_order_id: Mapped[str | None] = mapped_column(String(120))
    provider_payment_id: Mapped[str | None] = mapped_column(String(120))
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="created")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Invoice(Base):
    __tablename__ = "invoices"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id", ondelete="CASCADE"), nullable=False)
    invoice_number: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(50), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(64))
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SupportTicket(Base):
    __tablename__ = "support_tickets"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    subject: Mapped[str] = mapped_column(String(220), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MockInterviewSession(Base):
    __tablename__ = "mock_interview_sessions"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    target_role: Mapped[str] = mapped_column(String(160), nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0)
    feedback_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ----------------------------- AI ASSISTANT -----------------------------
class AIConversation(Base):
    __tablename__ = "ai_conversations"
    __table_args__ = (
        Index("ix_ai_conv_user", "user_id", "updated_at"),
        Index("ix_ai_conversations_user_agent", "user_id", "agent_id", desc("updated_at")),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(220), default="New conversation")
    role_context: Mapped[str] = mapped_column(String(40), default="student")
    agent_id: Mapped[str] = mapped_column(Text, default="orchestrator", nullable=False)
    summary: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active|archived
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIMessage(Base):
    __tablename__ = "ai_messages"
    __table_args__ = (
        Index("ix_ai_msg_conv", "conversation_id", "created_at"),
        CheckConstraint("status IN ('complete', 'incomplete', 'cancelled', 'error')", name="ai_messages_status_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("ai_conversations.id", ondelete="CASCADE"), nullable=False)
    parent_message_id: Mapped[str | None] = mapped_column(ForeignKey("ai_messages.id", ondelete="SET NULL"))
    request_id: Mapped[str | None] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # user|assistant|system|tool
    agent_id: Mapped[str | None] = mapped_column(Text)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    sources_json: Mapped[list] = mapped_column(JSON, default=list)
    model: Mapped[str | None] = mapped_column(String(80))
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="complete", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIKnowledgeDocument(Base):
    __tablename__ = "ai_knowledge_documents"
    __table_args__ = (Index("ix_ai_kb_status", "status", "category"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="product", nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)  # draft|published|archived
    content_text: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str | None] = mapped_column(String(300))
    filename: Mapped[str | None] = mapped_column(String(300))
    storage_path: Mapped[str | None] = mapped_column(String(500))
    content_hash: Mapped[str | None] = mapped_column(String(64))
    chunk_count: Mapped[int] = mapped_column(Integer, default=0)
    processing_status: Mapped[str] = mapped_column(String(20), default="pending")
    processing_error: Mapped[str | None] = mapped_column(Text)
    uploaded_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIFeedback(Base):
    __tablename__ = "ai_feedback"
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    message_id: Mapped[str] = mapped_column(ForeignKey("ai_messages.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    rating: Mapped[str] = mapped_column(String(10), nullable=False)  # up|down
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIUsageLog(Base):
    __tablename__ = "ai_usage_logs"
    __table_args__ = (Index("ix_ai_usage_user_day", "user_id", "created_at"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    conversation_id: Mapped[str | None] = mapped_column(ForeignKey("ai_conversations.id", ondelete="SET NULL"))
    model: Mapped[str | None] = mapped_column(String(80))
    task_type: Mapped[str | None] = mapped_column(String(40))
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0)
    estimated_cost_usd: Mapped[float] = mapped_column(Numeric(10, 6), default=0.0)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="ok")  # ok|error|rate_limited
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIKnowledgeChunk(Base):
    __tablename__ = "ai_knowledge_chunks"
    __table_args__ = (
        Index("ix_ai_chunks_doc", "document_id"),
        Index("ix_ai_chunks_hash", "content_hash"),
        UniqueConstraint("document_id", "chunk_index", name="uq_ai_chunk_doc_index"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    document_id: Mapped[str] = mapped_column(ForeignKey("ai_knowledge_documents.id", ondelete="CASCADE"), nullable=False)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    embedding: Mapped[str | None] = mapped_column(VectorType(768))
    embedding_model: Mapped[str | None] = mapped_column(String(80))
    page_number: Mapped[int | None] = mapped_column(Integer)
    section: Mapped[str | None] = mapped_column(String(200))
    token_estimate: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIMemoryItem(Base):
    __tablename__ = "ai_memory_items"
    __table_args__ = (
        Index("ix_ai_memory_user_active", "user_id", "is_active", desc("updated_at")),
        CheckConstraint("provenance IN ('verified', 'user_stated', 'inferred')", name="ai_memory_items_provenance_check"),
        CheckConstraint("confidence >= 0 AND confidence <= 1", name="ai_memory_items_confidence_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    category: Mapped[str] = mapped_column(Text, default="goal", nullable=False)
    memory_key: Mapped[str] = mapped_column(Text, nullable=False)
    memory_value: Mapped[str] = mapped_column(Text, nullable=False)
    provenance: Mapped[str] = mapped_column(Text, default="user_stated", nullable=False)
    confidence: Mapped[float] = mapped_column(Numeric(3, 2), default=0.90, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AILearningProgress(Base):
    __tablename__ = "ai_learning_progress"
    __table_args__ = (
        Index("ix_ai_learning_user_updated", "user_id", desc("updated_at")),
        CheckConstraint("mastery_percent >= 0 AND mastery_percent <= 100", name="ai_learning_progress_mastery_percent_check"),
        CheckConstraint("mode IN ('beginner', 'intermediate', 'advanced', 'exam', 'interview', 'project')", name="ai_learning_progress_mode_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    subject: Mapped[str] = mapped_column(Text, nullable=False)
    topic: Mapped[str] = mapped_column(Text, nullable=False)
    mode: Mapped[str] = mapped_column(Text, default="beginner", nullable=False)
    mastery_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_lessons: Mapped[list] = mapped_column(JSON, default=list)
    weak_areas: Mapped[list] = mapped_column(JSON, default=list)
    last_studied_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIPracticeTest(Base):
    __tablename__ = "ai_practice_tests"
    __table_args__ = (
        Index("ix_ai_practice_tests_user_created", "user_id", desc("created_at")),
        CheckConstraint("status IN ('generated', 'submitted', 'evaluated')", name="ai_practice_tests_status_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    subject: Mapped[str] = mapped_column(Text, nullable=False)
    topic: Mapped[str] = mapped_column(Text, nullable=False)
    exam_pattern: Mapped[str] = mapped_column(Text, default="mcq", nullable=False)
    difficulty: Mapped[str] = mapped_column(Text, default="intermediate", nullable=False)
    questions_json: Mapped[list] = mapped_column(JSON, default=list)
    answers_json: Mapped[dict] = mapped_column(JSON, default=dict)
    evaluation_json: Mapped[dict] = mapped_column(JSON, default=dict)
    score: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(Text, default="generated", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AICoverLetter(Base):
    __tablename__ = "ai_cover_letters"
    __table_args__ = (
        Index("ix_ai_cover_letters_user_updated", "user_id", desc("updated_at")),
        Index("ix_ai_cover_letters_job_id", "job_id"),
        Index("ix_ai_cover_letters_resume_id", "resume_id"),
        CheckConstraint("status IN ('draft', 'approved', 'archived')", name="ai_cover_letters_status_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    job_id: Mapped[str | None] = mapped_column(ForeignKey("jobs.id", ondelete="SET NULL"))
    resume_id: Mapped[str | None] = mapped_column(ForeignKey("resumes.id", ondelete="SET NULL"))
    company_name: Mapped[str] = mapped_column(String(220), nullable=False)
    job_title: Mapped[str] = mapped_column(Text, nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, default="draft", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIToolExecutionLog(Base):
    __tablename__ = "ai_tool_execution_logs"
    __table_args__ = (
        Index("ix_ai_tool_logs_user_created", "user_id", desc("created_at")),
        Index("ix_ai_tool_logs_tool_created", "tool_name", desc("created_at")),
        Index("ix_ai_tool_execution_logs_conversation_id", "conversation_id"),
        CheckConstraint("status IN ('ok', 'denied', 'error')", name="ai_tool_execution_logs_status_check"),
    )
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    conversation_id: Mapped[str | None] = mapped_column(ForeignKey("ai_conversations.id", ondelete="SET NULL"))
    agent_id: Mapped[str | None] = mapped_column(String(60))
    tool_name: Mapped[str] = mapped_column(String(80), nullable=False)
    args_json: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="ok", nullable=False)  # ok|denied|error
    result_summary: Mapped[str | None] = mapped_column(Text)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIEvaluationRecord(Base):
    __tablename__ = "ai_evaluation_records"
    __table_args__ = (Index("ix_ai_eval_records_created", desc("created_at")),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    run_label: Mapped[str] = mapped_column(String(120), nullable=False)
    dataset_version: Mapped[str | None] = mapped_column(String(80))
    model: Mapped[str | None] = mapped_column(String(80))
    rag_hit_rate: Mapped[float | None] = mapped_column(Numeric(5, 2))
    safety_pass_rate: Mapped[float | None] = mapped_column(Numeric(5, 2))
    judge_avg_score: Mapped[float | None] = mapped_column(Numeric(4, 2))
    router_accuracy: Mapped[float | None] = mapped_column(Numeric(5, 2))
    avg_latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    cases_count: Mapped[int] = mapped_column(Integer, default=0)
    details_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)



# ----------------------------- COMMUNITY CHANNEL PERMISSIONS -----------------------------
class ChannelPermission(Base):
    __tablename__ = "channel_permissions"
    __table_args__ = (Index("idx_fk_976f1ecb676aa1bb", "channel_id"),)
    id: Mapped[str] = mapped_column(UUIDStr, primary_key=True, default=uid)
    channel_id: Mapped[str] = mapped_column(ForeignKey("community_channels.id", ondelete="CASCADE"), nullable=False)
    role_name: Mapped[str] = mapped_column(Text, nullable=False)
    can_read: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_post: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
