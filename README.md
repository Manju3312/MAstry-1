# MAstry™ — Learn · Skill · Apply · Get Hired

AI-powered Career, Recruitment, and Student Community Ecosystem for India.

> **Infrastructure Rule:** 100% Native execution and managed cloud services (Vercel, Render, Supabase, Upstash/Redis Cloud). **Zero Docker / Zero containers.**

## Platform Overview

MAstry connects four real user roles in one product:

- **Students** — build verified profiles, upload resumes, discover verified jobs, apply natively, track applications, and use the AI Career Agent for resume tailoring, match scores, and interview prep.
- **Recruiters / Employers** — verified organizations post jobs, review applicants in a pipeline (shortlist → interview → offer/reject), schedule interviews, and leave candidate notes.
- **Campus / TPO** — institutions manage placement campaigns, invite and verify students, and track placement reports.
- **Platform Admin** — verifies organizations, jobs, profiles, and role requests; moderates communities; manages users, plans, and audit logs.

Every job listing is tied to a verified organization and goes through admin verification before students can see or apply to it. Applications trigger in-app notifications and transactional emails to both the candidate and the employer team.

## Quick Start (Native Windows / macOS / Linux)

```powershell
# 1. Install Node workspace dependencies
pnpm install

# 2. Install Python dependencies with uv
uv sync

# 3. Copy env config and fill in secrets
cp .env.example .env   # then set DATABASE_URL, Supabase keys, etc.

# 4. Run Frontend (http://localhost:3000) + Backend API (http://localhost:8000)
.\start.ps1
```

Or run manually:
- Backend API: `uv run uvicorn app.main:app --reload --app-dir apps/api`
- Frontend Web: `pnpm --filter web dev`
- Background Worker (with `REDIS_URL`): `uv run celery -A apps.worker.main.celery worker --beat --loglevel=INFO`

## Environment

Key variables in `.env` (see `.env.example` for the full list):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection (Supabase pooler in production) |
| `SUPABASE_URL` + service/publishable keys | Auth, storage, and realtime |
| `RESEND_API_KEY` or `SMTP_*` | Transactional email (verification codes, application alerts) |
| `WEB_ORIGIN` | Frontend origin allowed by CORS and used in email links |
| `DEMO_SEED` | `false` in production — no fake accounts or data are created |
| `APP_ENV` | `development` or `production` |

> **Note:** Email verification codes and application notifications require a working mailer (`RESEND_API_KEY` or SMTP). In `APP_ENV=development` without a mailer, the OTP is returned in the API response as `development_code` for local testing only.

## Roles & Access

Roles are never self-assigned: every signup starts as a **student**, and recruiter / institution / employer_admin roles require admin approval via role requests and organization verification. Admin accounts cannot be self-registered.

## Repo Layout

```
apps/
  api/      FastAPI backend (auth, jobs, applications, recruiter, campus, admin, community, AI agent)
  web/      Next.js 16 frontend (marketing site + role workspaces)
  worker/   Celery background worker
packages/   Shared libraries
ai/         AI evaluators (resume tailoring, matching, interviews)
supabase/   SQL migrations and RLS policies
infrastructure/  Local runner and smoke scripts
docs/       Architecture, ERD, schema, security documentation
```

## Testing

```powershell
uv run pytest          # backend test suite
cd apps/web
pnpm typecheck         # TypeScript check
pnpm lint              # ESLint
pnpm test              # Vitest unit tests
pnpm build             # production build
```

A live end-to-end smoke script covering all roles and feature areas is at `data/full_product_test.py` (run from `apps/api` with `uv run python ../../data/full_product_test.py`).

## Documentation
- [Gap Report](docs/GAP_REPORT.md)
- [Database ERD](docs/DATABASE_ERD.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Screen Inventory](docs/SCREEN_INVENTORY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [AI Architecture](docs/AI_ARCHITECTURE.md)
- [Security & DPDP](docs/SECURITY.md)
