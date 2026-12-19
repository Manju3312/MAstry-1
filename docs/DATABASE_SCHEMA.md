# MAstry — Live Database Schema

**Source of truth:** Supabase PostgreSQL project `ndzzjufygfkmiowinjak`, checked against `apps/api/app/models/entities.py`.

The live `public` schema contains **76 tables**. The backend model inventory is being kept at **76 SQLAlchemy models**. Every public table has Row-Level Security enabled and at least one policy. Supabase-managed schemas such as `auth`, `storage`, and `realtime` are managed by Supabase and are not part of this application-table count.

## 1. Identity and access — 7 tables

- `profiles`, `roles`, `user_roles`
- `account_role_requests`, `profile_verifications`
- `user_consents`, `email_verifications`

## 2. Student profile — 8 tables

- `institutions`, `student_profiles`
- `educations`, `experiences`
- `skills`, `user_skills`
- `projects`, `certifications`

Student profile data includes academic details, graduation and CGPA, preferences, onboarding state, visibility, and social links. Education, experience, skills, projects, and certifications are separate related records.

## 3. Organizations — 3 tables

- `organizations`
- `organization_members`
- `organization_verifications`

## 4. Marketplace and jobs — 8 tables

- `job_sources`, `jobs`, `job_skills`
- `job_application_questions`
- `job_verifications`, `job_status_history`
- `saved_jobs`, `opportunities`

Jobs hold eligibility, salary, employment mode, publishing and verification status, and recruiter-configured application requirements. Custom questions are stored separately in `job_application_questions`.

## 5. Resume center — 4 tables

- `resumes`
- `resume_facts`
- `resume_versions`
- `resume_analysis`

Original resumes, extracted factual evidence, tailored versions, and ATS analyses are stored separately.

## 6. Career agent — 5 tables

- `job_matches`
- `agent_runs`
- `agent_steps`
- `agent_approvals`
- `agent_tool_executions`

These persist job-match scores, workflow state, step outputs, execution history, and explicit human-approval records.

## 7. Applications — 4 tables

- `applications`
- `application_answers`
- `application_events`
- `application_consents`

Applications retain resume references, an application snapshot, custom-question answers, event history, consent evidence, and idempotency keys.

## 8. Community and messaging — 10 tables

- `communities`, `community_members`, `community_channels`
- `channel_permissions`
- `messages`, `message_reactions`
- `direct_conversations`, `direct_conversation_members`
- `community_events`, `moderation_reports`

**Important dependency:** `channel_permissions` is read by the private `can_access_channel(uuid)` database function. It is a required access-control table.

## 9. Recruitment, institution, and platform operations — 15 tables

- `recruiter_interviews`, `candidate_notes`
- `institution_members`, `campus_announcements`, `placement_campaigns`
- `notifications`, `notification_preferences`
- `email_logs`
- `plans`, `subscriptions`, `payments`, `invoices`
- `audit_logs`, `support_tickets`, `mock_interview_sessions`

## 10. Unified AI assistant and knowledge base — 6 tables

- `ai_conversations`, `ai_messages`
- `ai_feedback`, `ai_usage_logs`
- `ai_knowledge_documents`, `ai_knowledge_chunks`

The knowledge pipeline stores source documents and searchable chunks. Conversation history, feedback, usage, and retrieval evidence are retained separately.

## 11. Extended MAstry AI capabilities — 6 tables

- `ai_memory_items` — user-scoped memory with provenance and active state.
- `ai_learning_progress` — topic-level learning progress and mastery.
- `ai_practice_tests` — generated tests, answers, and evaluation.
- `ai_cover_letters` — cover-letter drafts optionally linked to a job and resume.
- `ai_tool_execution_logs` — tool inputs, outcome, latency, and error audit.
- `ai_evaluation_records` — aggregate model, RAG, safety, and router metrics.

These are intentional platform capabilities even where some currently have zero rows. `ai_evaluation_records` contains persisted evaluation records and is not disposable test data.

## PostgreSQL-specific columns

- `jobs.embedding`: pgvector `vector(1536)`.
- `jobs.search_tsv`: PostgreSQL `tsvector` full-text search column.
- `ai_knowledge_chunks.embedding`: pgvector `vector(768)`.
- `ai_conversations.agent_id` and `ai_messages.agent_id`: specialist-agent provenance.

Embedding and full-text-search operations use explicit SQL in the backend AI/search services.

## Security and integrity

- All **76 / 76** public tables have RLS enabled.
- All **76 / 76** public tables have at least one policy.
- User-owned AI data is protected by authenticated user-ownership predicates.
- Tool logs are user-scoped for authenticated reads/inserts; evaluation records are readable to authenticated users because they contain aggregate evaluation metrics.
- Supporting foreign-key indexes exist for `ai_cover_letters.job_id`, `ai_cover_letters.resume_id`, and `ai_tool_execution_logs.conversation_id`.

## Retired empty tables

The following tables were retired by a guarded cleanup migration after confirming each had zero rows and no active application, incoming-FK, or routine dependencies:

`user_sessions_metadata`, `job_locations`, `resume_version_facts`, `integration_submissions`, `community_roles`, `message_attachments`, `interview_participants`, `hiring_pipeline_events`.

They are historical migration artifacts only and are not part of the live schema.
