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
- **One Unified MAstry AI (`/ai`  AI Button)** — ChatGPT-style multi-agent workspace with **18 specialist agents** under one orchestrator (Platform Guide, Candidate Advisor, Job Discovery, Match & Eligibility, Resume Optimizer, Cover Letter Writer, Application Assistant, Personal Tutor, Exam Prep Coach, Coding Agent, Project Builder, Interview Coach, Career & Research, Communication Agent, plus Recruiter Suite: JD Architect, Candidate Analyst, Hiring Insights). Features streaming SSE chat, native Gemini function calling with RBAC + durable audit logging, Supabase `pgvector` RAG, XSS-safe Markdown/tables/code blocks with Copy, Stop/Regenerate, follow-up chips, `.pptx`/PDF/DOCX/TXT/CSV/MD/JSON/HTML attachment extraction, isolated personal memory, learning tracker, practice tests, cover letter generator, hybrid deterministic-first job matching, and one-click AI Auto-Apply with explicit approval.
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
| `/jobs/[slug]` | Full job details, eligibility criteria, recruiter-configured application requirements & custom questions (prefilled from student profile; LinkedIn/GitHub/Portfolio optional; no Photo/Location), resume selector, **Tailor in MAstry AI**, and **AI Auto-Apply** |
| `/opportunities` | Internships, fellowships, hackathons, and competitions synced live via Supabase Realtime |
| `/community` | Discord-style community servers, channels, threads, emoji reactions, typing indicators, online count, and click-to-DM |
| `/ai` | ChatGPT-style MAstry AI multi-agent workspace — 18 specialist agents, streaming SSE chat with `<AiMarkdown />` (tables, code copy), Stop/Regenerate, follow-up chips, `.pptx`/PDF/DOCX/TXT/CSV attachments, live tool badges, Memory, Learning Progress, Exam Prep practice tests, Cover Letters, Resumes, and Application Approvals |
| `/dashboard` | Student Hub — profile (incl. phone, education, semester, backlogs), resume upload/default/download (Supabase Storage signed URLs), live applications with interview links and recruiter reply timeline, saved jobs |
| `/recruiter` | Recruiter Hub — post jobs with Application Requirements Builder (8 custom question types with locked answer snapshots), live applicant pipeline, resume download, **Review & Reply** (emails candidate + updates portal live), interview scheduling |
| `/admin` | Admin verification queues updated live via `admin:queues` |
| `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/callback` | Auth & Email OTP verification flows |
| `/privacy`, `/terms` | Legal & privacy pages |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Lucide Icons |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2, slowapi rate limiting, Uvicorn WebSockets |
| Database | PostgreSQL on **Supabase** with Row-Level Security & pgvector HNSW (`supabase/migrations/0001`–`0020`) |
| Realtime | FastAPI WebSocket Hub (`WS /api/v1/ws`) + **Supabase Realtime** (`supabase_realtime`) |
| Auth | Supabase Auth + MAstry JWT sessions + Email OTP verification |
| Storage | Supabase Storage (private buckets including `resumes` and `ai-knowledge` with signed URL downloads) |
| Email | SMTP (STARTTLS) or Resend HTTPS API (`email_logs` tracking, idempotency, retries) |
| AI | Google Gemini (`gemini-3.5-flash-lite` primary with fallbacks + native `functionDeclarations` tool calling + `gemini-embedding-001` 768-dim RAG), unified `app/services/ai/` orchestrator + 6-template Resume Studio, LangGraph career agent (`ai/`), Supabase `pgvector` (**15** published docs / **355** embedded chunks) |
| Testing & Tooling | pnpm, uv, pytest (**39 passing**), Vitest (**3 passing**), ESLint, TypeScript |

---

## MAstry AI Intelligence & RAG Pipeline

- **Specialist Routing & Orchestration** (`apps/api/app/services/ai_agents/registry.py`, `apps/api/app/services/ai_assistant.py`):
  - Weighted word-boundary phrase router with prompt-injection priority (**74/74 = 100%** on `MAI-12` benchmark; **14/14 = 100%** on held-out eval cases).
  - Native Gemini multi-step tool calling (`MAX_TOOL_ROUNDS = 2`) with server-side RBAC enforcement and persistent logging in `public.ai_tool_execution_logs`.
  - Controlled tools: `search_jobs`, `get_job_details`, `calculate_job_eligibility` (deterministic checks marking missing profile fields as `unknown_missing_data`), `preview_application_draft` (read-only preview + duplicate check + approval reminder), `get_my_applications`, `get_my_profile`, `get_my_resumes`, `analyze_resume_ats`, `get_my_saved_jobs`, `get_my_interviews`, `get_learning_progress`, `search_platform_documentation`, and recruiter org tools (`get_recruiter_pipeline`, `get_my_org_jobs`, `get_recent_applicants`).
- **Supabase `pgvector` Hybrid RAG** (`apps/api/app/services/ai_knowledge.py`):
  - **14** published verified playbooks & train-split domain digests, **349/349** embedded 768-dim vectors (`gemini-embedding-001`), **7/7 (100%)** probe hit rate.
- **Safety & Observability**:
  - Untrusted document / prompt-injection defense, privacy & cross-user memory isolation, anti-cheating rule for live exams, no fabricated jobs/metrics/guarantees, cost estimation (`estimate_cost_usd`), `/api/v1/ai/tool-logs`, and persisted eval runs in `public.ai_evaluation_records` (**4.93/5.00** avg judge score).
- **AI Scripts (`infrastructure/scripts/`):**
  - `prepare_and_audit_ai_dataset.py` — cleans raw dataset (`14,058` → `14,006` rows, zero family leakage) and exports CSV/JSONL splits + `gemini_sft_ready.jsonl` under `data/ai_dataset/cleaned/` (gitignored).
  - `ingest_mastry_ai_playbooks.py` — idempotently embeds verified playbooks and train-split digests into Supabase `pgvector`.
  - `eval_mastry_ai.py` — runs live RAG probes + Gemini 14-case evaluation and persists results to `public.ai_evaluation_records`.

> **Note:** Standard Gemini Developer API keys do not support base-weight fine-tuning (`501 UNIMPLEMENTED` on `tunedModels`), so MAstry AI uses verified RAG + calibrated routing + structured prompts + live tool calling. If you choose to fine-tune weights on Google Cloud Vertex AI, `gemini_sft_ready.jsonl` is generated locally under `data/ai_dataset/cleaned/`.

---

## Repository Layout

```text
apps/
  web/           Next.js 16 frontend (App Router, AI Markdown, Realtime hooks, Tailwind 4)
  api/           FastAPI backend (REST v1, AI suite, WebSocket hub, SQLAlchemy models, Alembic)
  worker/        Optional background worker
ai/              LangGraph career agent, allowlisted tools, prompts, truthfulness evaluators
supabase/        PostgreSQL migrations (0001–0020) + RLS policies + Realtime publication
infrastructure/  Local runner, smoke tests, AI dataset/ingestion/evaluation scripts
docs/            Architecture, schema, API, and security documentation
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
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>
```

### 3. Run backend and frontend locally
```powershell
# Terminal 1 — FastAPI Backend + WebSocket Hub
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --app-dir apps/api

# Terminal 2 — Next.js Frontend (development)
pnpm --filter web dev

# Or run the optimized production frontend build
pnpm --filter web build
pnpm --filter web start
```

- Frontend: `http://localhost:3001`
- Backend API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`
- WebSocket Endpoint: `ws://localhost:8000/api/v1/ws`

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
# AI dataset audit, RAG ingestion & evaluation (optional)
uv run python infrastructure/scripts/prepare_and_audit_ai_dataset.py
uv run python infrastructure/scripts/ingest_mastry_ai_playbooks.py
uv run python infrastructure/scripts/eval_mastry_ai.py
```

---

## Security Notes
- Never commit `.env`, `.env.local`, service/secret keys, local datasets (`data/`), or token files — all are excluded by `.gitignore`.
- Recruiter accounts must use verified official organization email domains.
- Private WebSocket topics (`user:*`, `org:*`, `dm:*`, `admin:queues`, private `channel:*`) enforce server-side JWT and database authorization before subscription.
- All AI memory items, learning progress, practice tests, cover letters, and tool execution logs enforce owner-isolated Row-Level Security and server-side RBAC.
