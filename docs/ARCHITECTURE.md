# MAstry™ — Architecture & Deployment Guide (Zero Docker)

## 1. High-Level Architecture
- **Frontend (`apps/web`)**: Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, Zod, Recharts. Deployed on **Vercel**.
- **Backend (`apps/api`)**: Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic, SlowAPI. Deployed natively on **Render Web Service**.
- **AI Engine (`ai/`)**: LangGraph state machine with 13 allowlisted tools (`check_candidate_readiness`, `parse_default_resume`, `search_verified_jobs`, `check_job_eligibility`, `calculate_job_match`, `tailor_resume_for_job`, `compare_resume_versions`, `generate_application_answers`, `prepare_application`, `request_user_approval`, `apply_to_verified_job`, `list_my_applications`, `prepare_mock_interview`), OpenAI / Gemini / Groq adapter + deterministic local rules fallback.
- **Worker (`apps/worker`)**: Native Python Celery worker using managed Upstash / Redis Cloud (`REDIS_URL`), with automatic in-process `asyncio` fallback when `REDIS_URL` is unset.
- **Database & Storage**: Hosted **Supabase PostgreSQL** (`pgvector` + FTS + RLS) + **Supabase Auth / Storage / Realtime**, with local SQLite WAL mode for offline/unit test runs.

## 2. API Modules (`/api/v1`)
`/auth`, `/users`, `/profiles`, `/jobs`, `/opportunities`, `/companies`, `/resumes`, `/agent`, `/applications`, `/communities`, `/channels`, `/messages`, `/notifications`, `/recruiter`, `/campus`, `/admin`, `/billing`, plus `/health`.

## 3. Native Local Execution (Zero Docker)
1. Install JS dependencies: `pnpm install`
2. Install Python dependencies: `uv sync`
3. Start everything natively: `.\start.ps1` (or `python infrastructure/scripts/run_local.py`)
4. Manual terminals:
   - API: `uv run uvicorn app.main:app --reload --app-dir apps/api`
   - Web: `pnpm --filter web dev`
   - Worker (when `REDIS_URL` is configured): `uv run celery -A apps.worker.main.celery worker --beat --loglevel=INFO`
