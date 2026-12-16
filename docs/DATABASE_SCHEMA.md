# MAstry™ — Complete Database Schema Specification

All tables use `UUID` primary keys (`uuid_generate_v4()` / UUIDv4), `TIMESTAMPTZ` UTC timestamps (`created_at`, `updated_at`), strict foreign keys, unique/check constraints, and composite indexes.

## 1. Identity & Access (`6` tables)
- `profiles`: `id`, `email` (unique), `password_hash`, `full_name`, `phone`, `avatar_url`, `account_type` (`student|recruiter|employer|institution|admin`), `email_verified`, `status` (`active|suspended|deleted`), `is_minor`, `guardian_email`
- `roles`: `id`, `name` (`student|recruiter|employer_admin|institution_admin|admin`), `description`
- `user_roles`: `id`, `user_id`, `role_id`, `status` (`active|pending|rejected`), unique `(user_id, role_id)`
- `user_consents`: `id`, `user_id`, `consent_type` (`privacy_policy|terms_of_service|dpdp_processing|parental_consent|ai_tailoring`), `version`, `granted`, `granted_at`, `ip_address`
- `user_sessions_metadata`: `id`, `user_id`, `session_token_id`, `user_agent`, `ip_address`, `last_seen_at`, `revoked_at`
- `email_verifications`: `id`, `user_id`, `token_or_otp_hash`, `purpose` (`verify_email|reset_password`), `expires_at`, `consumed_at`

## 2. Student Profile (`8` tables)
- `institutions`: `id`, `name`, `slug`, `city`, `state`, `country`, `verified`
- `student_profiles`: `user_id` (PK -> `profiles.id`), `institution_id`, `college_name`, `headline`, `bio`, `degree`, `branch`, `current_year`, `graduation_year`, `cgpa`, `preferred_roles` (JSONB), `preferred_locations` (JSONB), `work_arrangement` (`remote|hybrid|onsite|any`), `experience_months`, `visibility` (`public|recruiters_only|private`), `onboarding_completed`, `onboarding_step`, `social_links` (JSONB)
- `educations`: `id`, `user_id`, `institution_name`, `degree`, `branch`, `start_year`, `end_year`, `grade`
- `experiences`: `id`, `user_id`, `company_name`, `title`, `employment_type`, `start_date`, `end_date`, `is_current`, `description`
- `skills`: `id`, `name` (unique), `category`
- `user_skills`: `id`, `user_id`, `skill_id`, `proficiency` (`beginner|intermediate|advanced`), unique `(user_id, skill_id)`
- `projects`: `id`, `user_id`, `title`, `description`, `tech_stack` (JSONB), `repo_url`, `live_url`
- `certifications`: `id`, `user_id`, `name`, `issuer`, `issued_at`, `credential_url`

## 3. Organizations (`3` tables)
- `organizations`: `id`, `kind` (`employer|institution`), `name`, `legal_name`, `slug` (unique), `website`, `official_email`, `industry`, `company_size`, `city`, `state`, `description`, `verification_status` (`pending|verified|rejected`), `created_by`
- `organization_members`: `id`, `organization_id`, `user_id`, `role` (`owner|admin|recruiter|viewer|tpo`), `status` (`active|pending|rejected`), unique `(organization_id, user_id)`
- `organization_verifications`: `id`, `organization_id`, `submitted_by`, `registration_ref`, `document_notes`, `status` (`pending|approved|rejected`), `reviewed_by`, `review_note`, `reviewed_at`

## 4. Marketplace & Jobs (`8` tables)
- `job_sources`: `id`, `name`, `source_type` (`native|ats|campus|provider|moderated`), `sync_enabled`
- `jobs`: `id`, `organization_id`, `source_id`, `created_by`, `title`, `slug` (unique), `description`, `responsibilities`, `education_criteria`, `experience_min_months`, `experience_max_months`, `salary_min`, `salary_max`, `currency` (`INR`), `employment_type` (`full_time|part_time|internship|fresher|graduate`), `work_mode` (`remote|hybrid|onsite`), `city`, `state`, `country`, `graduation_years` (JSONB), `eligibility_rules` (JSONB), `application_channel` (`native|external|ats`), `external_url`, `deadline_at`, `status` (`draft|pending_review|published|paused|closed|expired|rejected`), `verification_status` (`pending|verified|rejected`), `freshness_checked_at`, `search_text`, `embedding_json` (JSONB / pgvector `vector(1536)` in Postgres)
- `job_skills`: `id`, `job_id`, `skill_name`, `is_required`, unique `(job_id, skill_name)`
- `job_locations`: `id`, `job_id`, `city`, `state`, `country`, `is_remote`
- `job_verifications`: `id`, `job_id`, `reviewed_by`, `status`, `note`, `reviewed_at`
- `job_status_history`: `id`, `job_id`, `previous_status`, `new_status`, `changed_by`, `note`
- `saved_jobs`: `id`, `user_id`, `job_id`, unique `(user_id, job_id)`
- `opportunities`: `id`, `title`, `slug`, `category` (`internship|hackathon|competition|scholarship|fellowship|workshop|campus_recruitment`), `organizer`, `mode`, `location`, `deadline_at`, `description`, `apply_url`, `published`

## 5. Resume Center (`5` tables)
- `resumes`: `id`, `user_id`, `title`, `file_name`, `file_type`, `file_size_bytes`, `storage_path`, `raw_text`, `is_default`, `parsed_status` (`pending|parsed|failed`)
- `resume_facts`: `id`, `resume_id`, `fact_type` (`skill|experience|education|project|certification`), `fact_text`, `structured_json` (JSONB)
- `resume_versions`: `id`, `user_id`, `resume_id`, `job_id`, `title`, `template_name`, `content_markdown`, `tailored_summary`, `ats_score`, `diff_notes` (JSONB), `status` (`draft|reviewed|approved|rejected`), `approved_by_student`, `approved_at`
- `resume_version_facts`: `id`, `resume_version_id`, `source_fact_id`, `preserved`
- `resume_analysis`: `id`, `resume_id`, `job_id`, `ats_score`, `matched_keywords` (JSONB), `missing_keywords` (JSONB), `recommendations` (JSONB)

## 6. AI Career Agent (`5` tables)
- `job_matches`: `id`, `user_id`, `job_id`, `match_score`, `eligibility_passed`, `eligibility_reasons` (JSONB), `matched_skills` (JSONB), `missing_skills` (JSONB), unique `(user_id, job_id)`
- `agent_runs`: `id`, `user_id`, `prompt`, `status` (`queued|running|awaiting_approval|completed|failed|cancelled`), `current_step`, `checkpoint_state` (JSONB), `error_message`, `token_usage`, `started_at`, `completed_at`
- `agent_steps`: `id`, `run_id`, `step_order`, `step_name`, `status` (`pending|running|completed|failed|skipped`), `summary`, `output_json` (JSONB)
- `agent_approvals`: `id`, `run_id`, `user_id`, `job_id`, `resume_version_id`, `prepared_answers` (JSONB), `status` (`pending|approved|rejected|submitted`), `decided_at`
- `agent_tool_executions`: `id`, `run_id`, `tool_name`, `input_json` (JSONB), `output_json` (JSONB), `success`, `duration_ms`

## 7. Applications (`5` tables)
- `applications`: `id`, `user_id`, `job_id`, `organization_id`, `resume_version_id`, `source`, `submission_channel` (`native|ats|external`), `idempotency_key` (unique), `status` (`draft|ready_for_approval|approved|submission_pending|submitted|under_review|shortlisted|assessment|interview|selected|rejected|withdrawn|submission_failed`), `submitted_at`, unique `(user_id, job_id)`
- `application_answers`: `id`, `application_id`, `question_text`, `answer_text`, `ai_assisted`
- `application_events`: `id`, `application_id`, `event_type`, `previous_status`, `new_status`, `actor_user_id`, `source`, `note`
- `application_consents`: `id`, `application_id`, `user_id`, `consented`, `consent_text`, `consented_at`
- `integration_submissions`: `id`, `application_id`, `provider`, `external_reference`, `status`, `response_payload` (JSONB)

## 8. Community & Messaging (`12` tables)
- `communities`, `community_members`, `community_roles`, `community_channels`, `channel_permissions`, `messages`, `message_reactions`, `message_attachments`, `direct_conversations`, `direct_conversation_members`, `community_events`, `moderation_reports`

## 9. Recruitment, Institution & Platform (`15` tables)
- `recruiter_interviews`, `interview_participants`, `candidate_notes`, `hiring_pipeline_events`
- `institution_members`, `campus_announcements`, `placement_campaigns`
- `notifications`, `notification_preferences`, `plans`, `subscriptions`, `payments`, `invoices`, `audit_logs`, `support_tickets`, `mock_interview_sessions`, `contact_messages`
