# MAstry — Database Entity Relationship Diagram

The following relationships describe the current 76-table application schema. Some operational tables intentionally have no direct foreign-key relationship (for example, `ai_evaluation_records`).

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    profiles ||--o{ account_role_requests : requests
    profiles ||--o{ profile_verifications : verifies
    profiles ||--o{ user_consents : consents
    profiles ||--o{ email_verifications : verifies_email

    profiles ||--o| student_profiles : owns
    institutions ||--o{ student_profiles : enrolls
    profiles ||--o{ educations : has
    profiles ||--o{ experiences : has
    profiles ||--o{ user_skills : has
    skills ||--o{ user_skills : tags
    profiles ||--o{ projects : builds
    profiles ||--o{ certifications : earns

    profiles ||--o{ organizations : creates
    organizations ||--o{ organization_members : has
    profiles ||--o{ organization_members : joins
    organizations ||--o{ organization_verifications : verifies

    job_sources ||--o{ jobs : sources
    organizations ||--o{ jobs : publishes
    profiles ||--o{ jobs : creates
    jobs ||--o{ job_skills : requires
    jobs ||--o{ job_application_questions : asks
    jobs ||--o{ job_verifications : verifies
    jobs ||--o{ job_status_history : tracks
    profiles ||--o{ saved_jobs : saves
    jobs ||--o{ saved_jobs : saved
    institutions ||--o{ profile_verifications : supports

    profiles ||--o{ resumes : uploads
    resumes ||--o{ resume_facts : extracts
    resumes ||--o{ resume_versions : versions
    jobs ||--o{ resume_versions : tailors
    resumes ||--o{ resume_analysis : analyzes
    jobs ||--o{ resume_analysis : evaluates

    profiles ||--o{ job_matches : matches
    jobs ||--o{ job_matches : matched
    profiles ||--o{ agent_runs : starts
    agent_runs ||--o{ agent_steps : executes
    agent_runs ||--o{ agent_approvals : awaits
    agent_runs ||--o{ agent_tool_executions : records

    profiles ||--o{ applications : submits
    jobs ||--o{ applications : receives
    organizations ||--o{ applications : receives
    resumes ||--o{ applications : attaches
    resume_versions ||--o{ applications : attaches
    applications ||--o{ application_answers : answers
    job_application_questions ||--o{ application_answers : asks
    applications ||--o{ application_events : tracks
    applications ||--o{ application_consents : consents

    profiles ||--o{ communities : creates
    organizations ||--o{ communities : sponsors
    communities ||--o{ community_members : has
    profiles ||--o{ community_members : joins
    communities ||--o{ community_channels : contains
    community_channels ||--o{ channel_permissions : controls
    community_channels ||--o{ messages : stores
    profiles ||--o{ messages : sends
    messages ||--o{ message_reactions : receives
    profiles ||--o{ message_reactions : reacts
    direct_conversations ||--o{ direct_conversation_members : includes
    profiles ||--o{ direct_conversation_members : joins
    communities ||--o{ community_events : hosts
    profiles ||--o{ moderation_reports : reports

    applications ||--o{ recruiter_interviews : schedules
    profiles ||--o{ recruiter_interviews : schedules
    applications ||--o{ candidate_notes : annotates
    profiles ||--o{ candidate_notes : writes
    organizations ||--o{ institution_members : enrolls
    profiles ||--o{ institution_members : joins
    organizations ||--o{ campus_announcements : publishes
    organizations ||--o{ placement_campaigns : runs

    profiles ||--o{ notifications : receives
    profiles ||--o| notification_preferences : configures
    profiles ||--o{ email_logs : receives
    profiles ||--o{ subscriptions : subscribes
    plans ||--o{ subscriptions : defines
    organizations ||--o{ subscriptions : owns
    subscriptions ||--o{ payments : bills
    profiles ||--o{ payments : pays
    payments ||--o{ invoices : invoices
    profiles ||--o{ audit_logs : performs
    profiles ||--o{ support_tickets : opens
    profiles ||--o{ mock_interview_sessions : practices

    profiles ||--o{ ai_conversations : chats
    ai_conversations ||--o{ ai_messages : contains
    ai_conversations ||--o{ ai_usage_logs : meters
    profiles ||--o{ ai_usage_logs : uses
    ai_messages ||--o{ ai_feedback : receives
    profiles ||--o{ ai_feedback : submits
    profiles ||--o{ ai_knowledge_documents : uploads
    ai_knowledge_documents ||--o{ ai_knowledge_chunks : splits

    profiles ||--o{ ai_memory_items : remembers
    profiles ||--o{ ai_learning_progress : studies
    profiles ||--o{ ai_practice_tests : practices
    profiles ||--o{ ai_cover_letters : drafts
    jobs ||--o{ ai_cover_letters : targets
    resumes ||--o{ ai_cover_letters : references
    profiles ||--o{ ai_tool_execution_logs : owns
    ai_conversations ||--o{ ai_tool_execution_logs : logs
```

`ai_evaluation_records` is intentionally independent and stores aggregate evaluation runs. PostgreSQL vector and text-search columns are implemented on `jobs` and `ai_knowledge_chunks`; they do not add foreign-key relationships.
