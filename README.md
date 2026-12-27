# MHAstry™ — Bridging Talent & Opportunities

**Enterprise career, recruitment, opportunities, community, and unified AI platform connecting Candidates and Recruiters.**

- **Candidates** discover verified jobs, apply to hackathons/scholarships/fellowships/internships natively, build ATS-optimized resumes, prepare for interviews, and track every application in real time.
- **Recruiters** register verified organizations, publish job requisitions and programs/events, screen candidates with advisory AI talent ranking, download resumes, schedule interviews, and notify applicants directly.
- **MHAstry AI** operates as one unified intelligence engine across education, coding, interviews, resume tailoring, career guidance, and recruiter screening.

---

## Core Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Lucide Icons (`apps/web`) |
| **Backend** | FastAPI, SQLAlchemy 2.0, Pydantic v2, Uvicorn WebSockets, slowapi (`apps/api`) |
| **Database** | Supabase PostgreSQL — **70** live tables (`69` ORM + `alembic_version`), RLS enabled on **100%**, `pgvector` RAG (`supabase/migrations/0001–0023`) |
| **Realtime** | Authenticated FastAPI WebSocket Hub (`WS /api/v1/ws`) + Supabase Realtime (`supabase_realtime`) |
| **Storage & Auth** | Supabase Auth + JWT sessions + Email OTP verification + Private Storage buckets |
| **Email** | Brevo / Resend HTTPS API or SMTP (`email_logs` tracking, idempotency, strict sender/recipient routing) |
| **AI Engine** | Unified M-UAE orchestrator supporting Groq (primary), Cohere, Google Gemini, and self-hosted vLLM; `pgvector` hybrid RAG (`5` playbooks / `65` embedded chunks) |
| **Tests & Tooling** | `uv`, `pnpm`, `pytest` (**87 passing**), `vitest` (**5 passing**), ESLint, TypeScript |

---

## Route Map (45 Dedicated Next.js Routes)

| Portal | Routes |
|---|---|
| **Public & Auth** | `/`, `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/callback` |
| **Jobs** | `/jobs`, `/jobs/remote`, `/jobs/hybrid`, `/jobs/onsite`, `/jobs/[slug]` |
| **Opportunities** | `/opportunities`, `/opportunities/internships`, `/opportunities/hackathons`, `/opportunities/fellowships`, `/opportunities/scholarships` |
| **Candidate Hub** | `/dashboard`, `/dashboard/resumes`, `/dashboard/applications`, `/dashboard/saved` |
| **Community** | `/community` |
| **MHAstry AI** | `/ai`, `/ai/resumes`, `/ai/cover-letters`, `/ai/learning`, `/ai/exams`, `/ai/memory`, `/ai/approvals` |
| **Recruiter Hub** *(direct URL login)* | `/recruiter/login`, `/recruiter/signup`, `/recruiter`, `/recruiter/post-job`, `/recruiter/opportunities`, `/recruiter/applicants`, `/recruiter/screening`, `/recruiter/verification` |
| **Admin** | `/admin` |
| **Legal & Governance** | `/policies`, `/privacy`, `/terms`, `/ai-policy`, `/cookies`, `/community-guidelines`, `/grievance` |

---

## Repository Structure

```text
apps/
  web/              Next.js 16 frontend (45 routes, components, API/realtime clients)
  api/              FastAPI backend (16 REST routers, 184 endpoints, WebSocket hub, ORM, tests)
  worker/           Optional Celery reminder worker (Redis-backed)
ai/                 Prompts, tools, dataset pipeline, QLoRA config & evaluators
data/               Curated AI datasets & evaluation reports
infrastructure/     Local runner, smoke tests, vLLM, Render blueprint & RAG ingestion scripts
supabase/           PostgreSQL migrations (0001–0023) & Row-Level Security policies
```

---

## Quick Start (Local Development)

### 1. Install dependencies
```powershell
uv sync
pnpm install
```

### 2. Configure environment variables
- Backend: copy `.env.example` → `.env` and fill Supabase, JWT, AI provider, and email keys.
- Frontend: create `apps/web/.env.local`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8002
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>
```

### 3. Run backend & frontend
```powershell
# Terminal 1 — FastAPI Backend + WebSocket Hub
uv run uvicorn app.main:app --host 0.0.0.0 --port 8002 --app-dir apps/api

# Terminal 2 — Next.js Frontend
pnpm --filter web exec next dev -p 3002
```
- Frontend: `http://localhost:3002`
- API Docs: `http://localhost:8002/docs`
- Health Check: `http://localhost:8002/health`

### 4. Verify everything
```powershell
uv run pytest apps/api/tests -q --tb=short
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web test
```

---

## Production Deployment

- **Frontend (Vercel):** Root directory `apps/web`, framework `nextjs`, env var `NEXT_PUBLIC_API_BASE_URL` pointing to your Render backend URL.
- **Backend (Render):** Blueprint at [infrastructure/deployment/render.yaml](infrastructure/deployment/render.yaml) (`PYTHONPATH=apps/api:. uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/health`).
- **Database (Supabase):** Apply migrations under `supabase/migrations/0001`–`0023`.

> **Email note:** Render's free tier blocks outbound SMTP ports (`25/465/587`). Use `BREVO_API_KEY` or `RESEND_API_KEY` with a verified `EMAIL_FROM` address in production.
