# MAstry — Live Database Schema

**Source of truth:** Supabase PostgreSQL project `ndzzjufygfkmiowinjak`, matched against `apps/api/app/models/entities.py`.

The live `public` schema contains **76 tables**. The backend contains **76 SQLAlchemy models**, and the table and column inventories match. Every public table has Row-Level Security enabled and at least one policy. Supabase-managed schemas such as `auth`, `storage`, and `realtime` are managed by Supabase and are not part of the 76 application tables.

## 1. Identity and access — 7 tables

- `profiles` — platform identity and user profile.
- `roles`, `user_roles` — role catalog and granted user roles.
- `account_role_requests` — requests to change or add account roles.
- `profile_verifications` — student/profile verification workflow.
- `user_consents` — records policy and processing consent.
- `email_verifications` — hashed email OTP and verification lifecycle.

## 2. Student profile — 8 tables

- `institutions`, `student_profiles`
- `educations`, `experiences`
- `skills`, `user_skills`
- `projects`, `certifications`

The student profile stores academic details, graduation and CGPA data, preferences, onboarding progress, visibility, and social links. Education, work experience, skills, projects, and certifications are separate related records.

## 3. Organizations — 3 tables

- `organizations`
- `organization_members`
- `organization_verifications`

Organizations represent employers and institutions. Memberships carry roles and verification state; verification records retain submission and review evidence.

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

Original resumes, extracted factual evidence, tailored versions, and ATS analyses are stored separately. The source evidence remains available to support transparent resume tailoring.

## 6. Career agent — 5 tables

- `job_matches`
- `agent_runs`
- `agent_steps`
- `agent_approvals`
- `agent_tool_executions`

These tables persist job-match scores, LangGraph workflow state, step outputs, execution history, and explicit human approval records.

## 7. Applications — 4 tables

- `applications`
- `application_answers`
- `application_events`
- `application_consents`

Applications retain the selected resume references, application snapshot, custom-question answers, event timeline, consent evidence, and idempotency key.

## 8. Community and messaging — 10 tables

- `communities`, `community_members`, `community_channels`
- `channel_permissions`
- `messages`, `message_reactions`
- `direct_conversations`, `direct_conversation_members`
- `community_events`, `moderation_reports`

**Important dependency:** `channel_permissions` is used by the private `can_access_channel(uuid)` database function and must not be removed as an apparently unused table.

## 9. Recruitment, institution, and platform operations — 15 tables

- `recruiter_interviews`, `candidate_notes`
- `institution_members`, `campus_announcements`, `placement_campaigns`
- `notifications`, `notification_preferences`
- `email_logs`
- `plans`, `subscriptions`, `payments`, `invoices`
- `audit_logs`, `support_tickets`, `mock_interview_sessions`

These cover recruiter scheduling and applicant review, campus placement workflows, user notifications, transactional email history, billing, audit, support, and interview practice.

## 10. Unified AI assistant and knowledge base — 6 tables

- `ai_conversations`, `ai_messages`
- `ai_feedback`, `ai_usage_logs`
- `ai_knowledge_documents`, `ai_knowledge_chunks`

The AI knowledge pipeline keeps uploaded source documents and their searchable chunks. Conversation history, feedback, token usage, and retrieval evidence are independently recorded.

## 11. Extended MAstry AI capabilities — 6 tables

- `ai_memory_items` — user-scoped memory with provenance and activation state.
- `ai_learning_progress` — topic-level learning progress and mastery.
- `ai_practice_tests` — generated tests, submitted answers, and evaluation results.
- `ai_cover_letters` — user-owned cover-letter drafts linked optionally to a job and resume.
- `ai_tool_execution_logs` — tool invocation inputs, outcome, latency, and errors.
- `ai_evaluation_records` — aggregate model/RAG/safety evaluation metrics.

These tables are intentionally retained even where some currently have zero rows; they represent defined platform capabilities. `ai_evaluation_records` currently contains evaluation records and is not disposable test clutter.

## PostgreSQL-specific columns

- `jobs.embedding`: pgvector `vector(1536)`.
- `jobs.search_tsv`: PostgreSQL `tsvector` full-text search column.
- `ai_knowledge_chunks.embedding`: pgvector `vector(768)`.
- `ai_conversations.agent_id` and `ai_messages.agent_id`: unified assistant/agent provenance.

The SQLAlchemy models declare these fields using PostgreSQL-specific types. Embedding and full-text search operations continue to use explicit SQL in the AI/search services.

## Security and migration status

- All **76 / 76** public tables have RLS enabled.
- All **76 / 76** public tables have at least one policy.
- User-owned AI data uses authenticated user ownership predicates.
- Tool execution logs are user-scoped for authenticated reads/inserts; evaluation records are readable by authenticated users because they contain aggregate evaluation metrics.
- Foreign-key indexes were added for `ai_cover_letters.job_id`, `ai_cover_letters.resume_id`, and `ai_tool_execution_logs.conversation_id`.

## Retired empty tables

The following tables were removed by migration `20261219140630_mastry_017_remove_unused_empty_tables`. At cleanup time each had zero rows, no incoming foreign keys, and no active routine or view dependencies; the migration also used `DROP ... RESTRICT`:

`user_sessions_metadata`, `job_locations`, `resume_version_facts`, `integration_submissions`, `community_roles`, `message_attachments`, `interview_participants`, `hiring_pipeline_events`.

They are deliberately absent from the live 76-table schema and backend model inventory.
