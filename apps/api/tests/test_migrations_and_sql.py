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
