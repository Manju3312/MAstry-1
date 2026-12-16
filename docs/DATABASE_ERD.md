# MAstry™ — Database Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    profiles ||--o{ user_consents : records
    profiles ||--o| student_profiles : owns
    institutions ||--o{ student_profiles : enrolls
    profiles ||--o{ educations : has
    profiles ||--o{ experiences : has
    profiles ||--o{ user_skills : has
    skills ||--o{ user_skills : tagged
    profiles ||--o{ projects : builds
    profiles ||--o{ certifications : earns

    organizations ||--o{ organization_members : employs
    profiles ||--o{ organization_members : joins
    organizations ||--o{ organization_verifications : audited_by
    organizations ||--o{ jobs : publishes
    job_sources ||--o{ jobs : ingests
    jobs ||--o{ job_skills : requires
    jobs ||--o{ job_locations : located_at
    jobs ||--o{ job_verifications : moderated_by
    jobs ||--o{ job_status_history : tracks
    profiles ||--o{ saved_jobs : saves
    jobs ||--o{ saved_jobs : saved_in

    profiles ||--o{ resumes : uploads
    resumes ||--o{ resume_versions : derives
    jobs ||--o{ resume_versions : tailored_for
    resumes ||--o{ resume_facts : extracts
    resume_versions ||--o{ resume_version_facts : preserves
    resumes ||--o{ resume_analysis : scored_by

    profiles ||--o{ job_matches : matched_to
    jobs ||--o{ job_matches : matched_for
    profiles ||--o{ agent_runs : initiates
    agent_runs ||--o{ agent_steps : executes
    agent_runs ||--o{ agent_approvals : requires
    agent_runs ||--o{ agent_tool_executions : logs

    profiles ||--o{ applications : submits
    jobs ||--o{ applications : receives
    resume_versions ||--o{ applications : attaches
    applications ||--o{ application_answers : answers
    applications ||--o{ application_events : timeline
    applications ||--o{ application_consents : authorizes
    applications ||--o{ integration_submissions : syncs

    communities ||--o{ community_members : has
    communities ||--o{ community_roles : defines
    communities ||--o{ community_channels : contains
    community_channels ||--o{ channel_permissions : enforces
    community_channels ||--o{ messages : stores
    messages ||--o{ message_reactions : receives
    messages ||--o{ message_attachments : includes
    direct_conversations ||--o{ direct_conversation_members : includes
    communities ||--o{ community_events : hosts

    applications ||--o{ recruiter_interviews : schedules
    recruiter_interviews ||--o{ interview_participants : includes
    applications ||--o{ candidate_notes : annotated_with
    applications ||--o{ hiring_pipeline_events : transitions

    organizations ||--o{ institution_members : links
    organizations ||--o{ campus_announcements : posts
    organizations ||--o{ placement_campaigns : runs

    plans ||--o{ subscriptions : defines
    profiles ||--o{ subscriptions : subscribes
    subscriptions ||--o{ payments : billed_via
    payments ||--o{ invoices : generates
    profiles ||--o{ notifications : receives
    profiles ||--o{ audit_logs : performs
    profiles ||--o{ support_tickets : submits
```
