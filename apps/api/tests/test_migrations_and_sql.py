"""Database schema, Supabase SQL RLS policies, and strict zero-Docker verification tests."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def test_no_docker_files_in_repository():
    forbidden = {"dockerfile", "docker-compose.yml", "docker-compose.yaml", ".dockerignore"}
    found: list[Path] = []
    for path in ROOT.rglob("*"):
        if any(part in {".venv", "node_modules", ".git", ".next"} for part in path.parts):
            continue
        if path.is_file() and path.name.lower() in forbidden:
            found.append(path)
    assert found == [], f"Forbidden container files present: {found}"


def test_supabase_migrations_define_core_tables_and_rls():
    init_sql = (ROOT / "supabase" / "migrations" / "0001_initial_schema.sql").read_text(encoding="utf-8")
    rls_sql = (ROOT / "supabase" / "migrations" / "0002_rls_policies.sql").read_text(encoding="utf-8")

    for table in ("profiles", "jobs", "resumes", "resume_versions", "agent_runs", "applications", "communities", "subscriptions", "audit_logs"):
        assert f"CREATE TABLE IF NOT EXISTS {table}" in init_sql or f"create table if not exists {table}" in init_sql.lower()

    assert "ENABLE ROW LEVEL SECURITY" in rls_sql
    assert "CREATE POLICY" in rls_sql



def test_orm_models_match_the_current_supabase_public_table_inventory():
    from app.core.database import Base
    import app.models.entities  # noqa: F401

    expected = {
        "profiles", "roles", "user_roles", "account_role_requests",
        "profile_verifications", "user_consents", "email_verifications",
        "institutions", "student_profiles", "educations", "experiences",
        "skills", "user_skills", "projects", "certifications",
        "organizations", "organization_members", "organization_verifications",
        "job_sources", "jobs", "job_application_questions", "job_skills",
        "job_status_history", "job_verifications", "saved_jobs", "opportunities",
        "resumes", "resume_facts", "resume_versions", "resume_analysis",
        "job_matches", "agent_runs", "agent_steps", "agent_approvals",
        "agent_tool_executions", "applications", "application_answers",
        "application_events", "application_consents", "communities",
        "community_members", "community_channels", "channel_permissions",
        "messages", "message_reactions", "direct_conversations",
        "direct_conversation_members", "community_events", "moderation_reports",
        "recruiter_interviews", "candidate_notes", "institution_members",
        "campus_announcements", "placement_campaigns", "notifications",
        "notification_preferences", "email_logs", "plans", "subscriptions",
        "payments", "invoices", "audit_logs", "support_tickets",
        "mock_interview_sessions", "ai_conversations", "ai_messages",
        "ai_knowledge_documents", "ai_feedback", "ai_usage_logs",
        "ai_knowledge_chunks", "ai_memory_items", "ai_learning_progress",
        "ai_practice_tests", "ai_cover_letters", "ai_tool_execution_logs",
        "ai_evaluation_records",
    }

    mapped = {table_name.split(".")[-1] for table_name in Base.metadata.tables}
    assert len(expected) == 76
    assert mapped == expected
