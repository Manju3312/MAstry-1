# MAstry™ — Learn · Skill · Apply · Get Hired

**Real-time AI Career, Recruitment, and Community Platform connecting Students and Recruiters.**

MAstry brings verified **Students** and **Recruiters** together into a single real-time talent platform powered by **one unified MAstry AI** — covering resume tailoring with ATS scoring, AI auto-apply, verified job discovery, recruiter applicant pipelines, email updates, and a Discord-style live community.

> **Infrastructure Rule:** 100% Native execution and managed cloud services (**Supabase**, **FastAPI**, **Next.js**). Zero Docker / zero containers.

---

## Core Architecture

```
LEARN → SKILL → APPLY → GET HIRED
```

- **Two verified account roles:**
  - **Student** — sign up with any email, verify via Email OTP, maintain a default resume & profile, apply manually or via AI Auto-Apply, track recruiter replies and scheduled interviews live.
  - **Recruiter** — requires an official professional/company email domain (personal webmail domains are rejected), verify via Email OTP, post job vacancies with eligibility rules, skills, and custom screening questions, review applicants with phone/email/resume download, send stage replies by email + live portal update, and schedule interviews.
- **Platform Admin (`/admin`)** — moderation console for reviewing organization, job, profile, and role verifications.
- **One Unified MAstry AI (`/ai`)** — single AI workspace for career/hiring Q&A, company-specific resume tailoring grounded in verified candidate facts with ATS compatibility scoring, technical & HR interview coaching, and one-click AI Auto-Apply.
- **Discord-Style Real-Time Community (`/community`)** — servers, channels, role badges (`Student` / `Recruiter` / `Admin`), threaded replies, emoji reactions, live typing indicators, online presence counts, and direct messages (DMs).

---

## Real-Time Technology Stack

MAstry delivers live updates without polling delays through two complementary real-time channels:

1. **FastAPI WebSocket Hub (`WS /api/v1/ws`)**
   - Implemented in `apps/api/app/services/realtime.py` and `apps/api/app/api/v1/realtime.py`.
   - JWT-authenticated with strict per-topic authorization:
     - `public:marketplace` — live verified job publishes, employer verifications, and new public communities.
     - `channel:<channel_id>` — instant messages, emoji reactions, typing indicators, and online presence counts.
     - `dm:<conversation_id>` — instant 1-to-1 direct messages and typing indicators.
     - `user:<user_id>` — live application status changes, recruiter reply notes, interview invites, and DM alerts.
     - `org:<organization_id>` — live incoming candidate applications and pipeline updates for recruiters.
     - `admin:queues` — live verification queue updates for platform admins.
2. **Supabase Realtime (Postgres Changes)**
   - Migration `supabase/migrations/0013_enable_supabase_realtime.sql` enables `REPLICA IDENTITY FULL` and adds `public.jobs`, `public.opportunities`, `public.communities`, and `public.community_channels` to the `supabase_realtime` publication (protected by existing `SELECT` RLS policies).
3. **Frontend Realtime Client (`apps/web/src/lib/realtime.ts`)**
   - Singleton WebSocket client with exponential-backoff reconnect, keepalive ping/pong, auth-aware reconnect on login/logout, React hooks (`useRealtimeTopics`, `useRealtimeStatus`, `useSupabaseTableChanges`), and a live status badge in `PlatformShell`.

---

## Feature & Route Map

### Frontend (`apps/web` — Next.js 16 App Router + Tailwind CSS 4)

| Route | Description |
|---|---|
| `/` | Landing page with 2-role selector (Student / Recruiter), live marketplace stats, and live verified jobs |
| `/jobs` | Live searchable/filterable board of verified jobs (mode, city, query, save) |
| `/jobs/[slug]` | Full job details, eligibility criteria, required company screening questions, resume selector, **Tailor in MAstry AI**, and **AI Auto-Apply** |
| `/opportunities` | Internships, fellowships, hackathons, and competitions synced live via Supabase Realtime |
| `/community` | Discord-style community servers, channels, threads, emoji reactions, typing indicators, online count, and click-to-DM |
| `/ai` | Unified MAstry AI studio (streaming SSE chat with live tool execution, inline company-tailored ATS resume designer + download, and one-click AI Auto-Apply) |
| `/dashboard` | Student Hub — profile (incl. phone number), resume upload/default/download (Supabase Storage signed URLs), live applications with interview links and recruiter reply timeline, saved jobs |
| `/recruiter` | Recruiter Hub — post jobs (eligibility, skills, custom screening questions), live applicant pipeline, resume download, **Review & Reply** (emails candidate + updates portal live), interview scheduling |
| `/admin` | Admin verification queues updated live via `admin:queues` |
| `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/callback` | Auth & Email OTP verification flows |
| `/privacy`, `/terms` | Legal & privacy pages |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Lucide Icons |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2, slowapi rate limiting, Uvicorn WebSockets |
| Database | PostgreSQL on **Supabase** with Row-Level Security & pgvector HNSW (`supabase/migrations/0001`–`0013`) |
| Realtime | FastAPI WebSocket Hub (`WS /api/v1/ws`) + **Supabase Realtime** (`supabase_realtime`) |
| Auth | Supabase Auth + MAstry JWT sessions + Email OTP verification |
| Storage | Supabase Storage (private buckets including `resumes` with signed URL downloads) |
| Email | SMTP (STARTTLS) or Resend HTTPS API (`email_logs` tracking, idempotency, retries) |
| AI | Google Gemini (`gemini-3.5-flash-lite` primary with fallbacks + `gemini-embedding-001` 768-dim embeddings), LangGraph career agent (`ai/`) |
| Testing & Tooling | pnpm workspaces, uv, pytest, Vitest, ESLint, TypeScript |

---

## Repository Layout

```text
apps/
  web/           Next.js 16 frontend (App Router, Realtime hooks, Tailwind 4)
  api/           FastAPI backend (REST v1, WebSocket hub, SQLAlchemy models, Alembic)
  worker/        Optional background worker
ai/              LangGraph career agent, allowlisted tools, prompts, truthfulness evaluators
supabase/        PostgreSQL migrations (0001–0013) + RLS policies + Realtime publication
infrastructure/  Local runner and smoke scripts
docs/            Architecture, schema, API, and security documentation
packages/        Workspace packages
```

---

## Quick Start (Native — No Docker)

### 1. Install dependencies
```powershell
uv sync
pnpm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` (backend) and create `apps/web/.env.local` (frontend):

```env
# apps/web/.env.local
NEXT_PUBLIC_API_BASE_URL=http://localhost:8001
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>
```

### 3. Run backend and frontend locally
```powershell
# Terminal 1 — FastAPI Backend + WebSocket Hub
uv run uvicorn app.main:app --host 0.0.0.0 --port 8001 --app-dir apps/api

# Terminal 2 — Next.js Frontend (development)
pnpm --filter web dev

# Or run the optimized production frontend build
pnpm --filter web build
pnpm --filter web start
```

- Frontend: `http://localhost:3001`
- Backend API Docs: `http://localhost:8001/docs`
- Health Check: `http://localhost:8001/health`
- WebSocket Endpoint: `ws://localhost:8001/api/v1/ws`

---

## Key Environment Variables (`.env`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Supabase PostgreSQL connection string |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL` | Supabase Auth, Storage, and JWT verification |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `EMAIL_FROM` | Transactional SMTP email (OTP, application confirmations, recruiter replies, interview invites) |
| `RESEND_API_KEY` | Optional Resend HTTPS email alternative |
| `GEMINI_API_KEY` / `GEMINI_MODEL` / `GEMINI_EMBEDDING_MODEL` | Unified MAstry AI chat, resume tailoring, screening answers, and RAG embeddings |
| `WEB_ORIGIN` | Allowed frontend origin for CORS and email links |
| `DEMO_SEED` | Keep `false` in production (zero fake/demo users or jobs) |
| `APP_ENV` | `development` or `production` |

---

## Verification Commands

```powershell
# Backend test suite
uv run pytest -q

# Frontend checks & production build
pnpm --filter web test
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web build
```

---

## Security Notes
- Never commit `.env`, `.env.local`, service/secret keys, or local token files — all are excluded by `.gitignore`.
- Recruiter accounts must use verified official organization email domains.
- Private WebSocket topics (`user:*`, `org:*`, `dm:*`, `admin:queues`, private `channel:*`) enforce server-side JWT and database authorization before subscription.
