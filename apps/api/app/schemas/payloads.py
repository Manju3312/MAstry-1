from __future__ import annotations

from typing import Any
from pydantic import BaseModel, EmailStr, Field


class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = None
    account_type: str = Field(default="student")
    accepted_terms: bool = True
    is_minor: bool = False
    guardian_email: EmailStr | None = None
    organization_name: str | None = None
    organization_website: str | None = None
    registration_ref: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class OAuthExchangeRequest(BaseModel):
    access_token: str = Field(min_length=10)
    account_type: str = Field(default="student")
    accepted_terms: bool = True
    organization_name: str | None = None
    organization_website: str | None = None


class SendOtpRequest(BaseModel):
    email: EmailStr | None = None


class VerifyEmailRequest(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    email: EmailStr | None = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str = Field(min_length=8, max_length=128)


class StudentProfileUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    college_name: str | None = None
    headline: str | None = None
    bio: str | None = None
    degree: str | None = None
    branch: str | None = None
    current_year: str | None = None
    current_semester: str | None = None
    graduation_year: int | None = None
    cgpa: float | None = None
    has_backlogs: bool | None = None
    preferred_roles: list[str] | None = None
    preferred_locations: list[str] | None = None
    work_arrangement: str | None = None
    experience_months: int | None = None
    visibility: str | None = None
    onboarding_completed: bool | None = None
    onboarding_step: int | None = None
    social_links: dict[str, Any] | None = None
    skills: list[str] | None = None


class JobQuestionPayload(BaseModel):
    id: str | None = None
    question_text: str = Field(min_length=2, max_length=500)
    question_description: str | None = None
    question_type: str = "short_answer"
    options: list[str] = Field(default_factory=list)
    is_required: bool = False
    display_order: int = 0


class JobQuestionsReorderRequest(BaseModel):
    ordered_ids: list[str] = Field(default_factory=list)


class JobCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=220)
    description: str = Field(min_length=20)
    responsibilities: str | None = None
    education_criteria: str | None = None
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    employment_type: str = "full_time"
    work_mode: str = "hybrid"
    city: str | None = None
    state: str | None = None
    country: str = "India"
    experience_min_months: int = Field(default=0, ge=0, le=1200)
    experience_max_months: int | None = Field(default=None, ge=0, le=1200)
    salary_min: float | None = Field(default=None, ge=0, le=1_000_000_000)
    salary_max: float | None = Field(default=None, ge=0, le=1_000_000_000)
    graduation_years: list[int] = Field(default_factory=list)
    eligibility_rules: dict[str, Any] = Field(default_factory=dict)
    application_requirements: dict[str, Any] | None = None
    custom_questions: list[JobQuestionPayload] = Field(default_factory=list)
    screening_questions: list[str] = Field(default_factory=list)
    application_channel: str = "native"
    external_url: str | None = None
    deadline_at: str | None = None
    submit_for_review: bool = True
    publish_immediately: bool = False


class TailorResumeRequest(BaseModel):
    job_id: str
    resume_id: str | None = None
    template_name: str = "mastry-clean"


class AgentRunRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=4000)
    resume_id: str | None = None
    target_job_id: str | None = None


class AutoApplyRequest(BaseModel):
    job_id: str
    resume_id: str | None = None
    # Deprecated client flag retained solely for backward-compatible parsing;
    # server NEVER treats this boolean as proof of submission consent.
    consented: bool | None = None


class ApproveSubmissionRequest(BaseModel):
    payload_hash: str | None = Field(default=None, max_length=64)


class QuestionAnswerPayload(BaseModel):
    question_id: str | None = None
    question_text: str | None = None
    answer: Any = None


class ApplyRequest(BaseModel):
    resume_version_id: str | None = None
    resume_id: str | None = None
    personal: dict[str, Any] | None = None
    education: dict[str, Any] | None = None
    professional: dict[str, Any] | None = None
    question_answers: list[QuestionAnswerPayload] = Field(default_factory=list)
    answers: dict[str, str] = Field(default_factory=dict)
    save_to_profile: bool = False
    consented: bool = True


class StatusDecisionRequest(BaseModel):
    decision: str
    note: str = ""


class StageUpdateRequest(BaseModel):
    status: str
    note: str | None = None


class CommunityCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    description: str | None = None
    category: str = "Technology"
    visibility: str = "public"


class MessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    parent_message_id: str | None = None


class SupportTicketRequest(BaseModel):
    email: EmailStr
    subject: str = Field(min_length=3, max_length=220)
    message: str = Field(min_length=5, max_length=5000)


class MockInterviewRequest(BaseModel):
    target_role: str
    question: str
    answer: str = Field(min_length=10)


class CompanyUpdateRequest(BaseModel):
    name: str | None = None
    legal_name: str | None = None
    website: str | None = None
    official_email: EmailStr | None = None
    industry: str | None = None
    company_size: str | None = None
    city: str | None = None
    state: str | None = None
    description: str | None = None


class OrgVerificationRequest(BaseModel):
    registration_ref: str = Field(min_length=3, max_length=120)
    document_notes: str = Field(min_length=5, max_length=2000)


class UserStatusRequest(BaseModel):
    status: str


class ReportResolveRequest(BaseModel):
    status: str  # resolved | dismissed
    note: str = ""


class CommunityEventCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = None
    starts_at: str
    location: str | None = None


class ChannelCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    channel_type: str = "text"
    description: str | None = None


class RoleRequestCreate(BaseModel):
    requested_role: str
    organization_id: str | None = None
    applicant_note: str | None = None


class OrganizationCreateRequest(BaseModel):
    kind: str = "employer"  # employer | institution
    name: str = Field(min_length=2, max_length=220)
    legal_name: str | None = None
    website: str | None = None
    official_email: EmailStr | None = None
    industry: str | None = None
    company_size: str | None = None
    city: str | None = None
    state: str | None = None
    description: str | None = None
    registration_ref: str | None = None


class MemberInviteRequest(BaseModel):
    email: EmailStr
    role: str = "recruiter"


class MemberUpdateRequest(BaseModel):
    role: str | None = None
    status: str | None = None


class VerificationDecisionRequest(BaseModel):
    decision: str  # approve | reject | changes_requested | needs_resubmission | revoke | expire
    note: str = ""
    expires_days: int | None = None


class JobUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=220)
    description: str | None = Field(default=None, min_length=20)
    responsibilities: str | None = None
    education_criteria: str | None = None
    required_skills: list[str] | None = None
    preferred_skills: list[str] | None = None
    employment_type: str | None = None
    work_mode: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    experience_min_months: int | None = None
    experience_max_months: int | None = None
    salary_min: float | None = None
    salary_max: float | None = None
    graduation_years: list[int] | None = None
    eligibility_rules: dict[str, Any] | None = None
    application_requirements: dict[str, Any] | None = None
    custom_questions: list[JobQuestionPayload] | None = None
    application_channel: str | None = None
    external_url: str | None = None
    deadline_at: str | None = None


class NotificationPreferencesUpdate(BaseModel):
    email_enabled: bool | None = None
    in_app_enabled: bool | None = None
    community_mentions: bool | None = None
    job_alerts: bool | None = None
    application_updates: bool | None = None
    interview_notifications: bool | None = None
    recruiter_notifications: bool | None = None
    announcements: bool | None = None
    security_alerts: bool | None = None
