# MAstry™ — Learn · Skill · Apply · Get Hired

**AI-powered Career, Recruitment, and Student Community Ecosystem for India.**

MAstry is a full-stack platform that connects students, recruiters, educational institutions, and platform administrators in one verified talent marketplace — from skill building and AI-assisted resume tailoring to job applications, hiring pipelines, and placement drives.

> **Infrastructure Rule:** 100% Native execution and managed cloud services (Vercel, Render, Supabase, Upstash/Redis Cloud). **Zero Docker / Zero containers.**

---

## What MAstry Does

```
LEARN → SKILL → DISCOVER → TAILOR → APPLY → GET HIRED
```

- **Students** build verified career profiles, master in-demand skills, discover verified jobs, tailor resumes with AI, apply natively, and track every application through to offer.
- **Recruiters & Employers** post verified jobs, review applicants in a structured pipeline, schedule interviews, and hire from a pool of verified candidates.
- **Institutions / TPOs** run campus placement drives, invite and verify students, and track placement outcomes.
- **Platform Admins** moderate the entire ecosystem — verifying organizations, jobs, profiles, and role requests while keeping full audit logs.

---

## Feature Map

### 1. Public Website & Job Discovery
- Marketing site with homepage, features, how-it-works, pricing, blog, FAQ, and role-specific landing pages (`/for-employers`, `/for-colleges`)
- Public job board with full-text search, city/mode/type/salary filters, verified-employer badges, and AI match previews for logged-in students
- Opportunities board — internships, fellowships, hackathons, competitions, scholarships, campus drives
- SEO endpoints: `sitemap.xml`, `robots.txt`

### 2. Authentication & Onboarding
- Email + password signup/login powered by **Supabase Auth** (with JWT session exchange)
- OAuth exchange flow for Supabase social sign-in
- Email verification via OTP codes (Resend/SMTP transactional email)
- Password reset via emailed codes
- Guided onboarding for students (education, skills, preferences, resume)
- Role requests: students can request recruiter / employer / institution roles — nothing privileged is self-assigned
- DPDP-compliant consent capture (privacy policy, terms, parental consent for minors)

### 3. Student Workspace (`/dashboard`)
- Career dashboard with notifications and application tracking
- **Jobs**: browse, filter, save jobs, view AI match scores, apply natively
- **Resume Studio**: upload, builder, ATS analyzer, version history, set-default, download
- **AI Career Agent**: human-in-the-loop agent that tailors resumes per job, scores ATS compatibility, answers career questions, and tracks run activity — every AI action requires approval
- **Applications**: tracker with full event history (submitted → under review → shortlisted → interview → selected/rejected) and withdraw option
- **Interviews**: AI mock interview sessions with question bank and results
- **Growth**: skill gap analysis, learning roadmap, profile strength
- **Settings**: profile edit, privacy controls, security

### 4. Recruiter & Employer Portal (`/recruiter`)
- Organization onboarding and company profile management
- Organization verification submission (registration proof)
- **Job management**: create, edit, submit for verification — jobs go live only after admin approval
- **Applicant pipeline**: per-job applicant lists, candidate profiles, stage moves (submitted → under_review → shortlisted → assessment → interview → selected/rejected), private candidate notes, interview scheduling with meeting links
- **Analytics**: hiring funnel stats per job and organization
- **Team management**: invite members, assign recruiter/employer_admin roles

### 5. Campus / Institution Portal (`/campus`)
- Placement cell dashboard with campaign stats
- Student roster: invite by email, verify institution membership, view profiles
- Placement campaigns (role, eligibility, CGPA, graduation year, drive dates)
- Campus opportunities, placement reports, announcements, community

### 6. Community & Messaging
- Public/private communities with categories, channels (text, study groups, announcements), events, and member management
- Real-time-style channel chat with reactions
- Direct messaging between users with conversation threads

### 7. Platform Admin (`/admin`)
- Overview stats: users, organizations, pending verifications, published jobs
- **Verification queues**: organization, profile (student), and job verifications with approve/reject/changes-requested flows and evidence review
- Job moderation: approve → publish, reject, request changes, revoke
- User management: role requests, account suspension, audit logs
- Subscription & payment oversight (Razorpay billing), community moderation, reports

### 8. Billing & Monetization
- Subscription plans: MAstry Free, Pro (students), Recruit, Campus (institutions)
- Razorpay orders, webhooks, invoices, and payment records

### 9. Notifications
- In-app notification center for all roles
- Transactional emails: email verification OTP, password reset, application submitted (candidate + employer team alert), stage updates, interview schedules

### 10. AI Layer (`ai/` + `/api/v1/agent`)
- LangGraph-powered career agent with resumable runs, approval gates, and audit trail
- Resume tailoring, ATS scoring, job-match evaluation, mock interviews, growth roadmaps
- Pluggable LLM providers (Gemini / Groq / OpenAI-compatible endpoints)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, TanStack Query, Zod |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2, slowapi rate limiting |
| Database | PostgreSQL on **Supabase** (migrations + RLS policies in `supabase/`) |
| Auth | Supabase Auth + custom JWT sessions |
| Storage | Supabase Storage (private buckets for resumes & verification evidence) |
| Email | Resend API or SMTP (Gmail/Brevo/SES-compatible) |
| Payments | Razorpay |
| AI | LangGraph, LangChain, provider-agnostic LLM integrations |
| Background | Celery worker (Redis) for reminders and async jobs |
| Tooling | pnpm workspaces, uv, pytest, Vitest, ESLint, TypeScript |

---

## Repo Layout

```
apps/
  api/        FastAPI backend — auth, jobs, applications, recruiter,
              campus, admin, community, messages, billing, AI agent
  web/        Next.js frontend — marketing site + role workspaces
  worker/     Celery background worker
packages/     Shared libraries
ai/           AI evaluators (resume tailoring, matching, interviews)
supabase/     SQL migrations + RLS policies
infrastructure/  Local runner (run_local.py) + smoke scripts
docs/         PRD, architecture, ERD, schema, security, testing docs
```

---

## Quick Start (Native — no Docker)

```powershell
# 1. Install dependencies
pnpm install
uv sync

# 2. Configure environment
cp .env.example .env   # set DATABASE_URL, Supabase keys, mailer, etc.

# 3. Run everything (API :8000 + Web :3000)
.\start.ps1
```

Or run services individually:

```powershell
# Backend API
uv run uvicorn app.main:app --reload --app-dir apps/api

# Frontend
pnpm --filter web dev

# Background worker (requires REDIS_URL)
uv run celery -A apps.worker.main.celery worker --beat --loglevel=INFO
```

API docs: `http://localhost:8000/docs` · Health: `http://localhost:8000/health`

## Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Supabase pooler) |
| `SUPABASE_URL`, `SUPABASE_*_KEY` | Auth, database, and private storage |
| `RESEND_API_KEY` **or** `SMTP_HOST/USER/PASSWORD` | Transactional email delivery |
| `EMAIL_FROM` | Sender address for transactional mail |
| `WEB_ORIGIN` | Frontend origin (CORS + email links) |
| `RAZORPAY_*` | Payment gateway credentials |
| `LLM_*` / `GEMINI_API_KEY` / `GROQ_API_KEY` | AI provider credentials |
| `REDIS_URL` | Celery broker (optional locally) |
| `DEMO_SEED` | `false` — no demo accounts/data in production |
| `APP_ENV` | `development` or `production` |

> **Email note:** verification codes and application alerts need a configured mailer. In `APP_ENV=development` without one, the OTP is echoed in the API response as `development_code` for local testing only.

## Testing

```powershell
# Backend
uv run pytest

# Frontend
cd apps/web
pnpm typecheck   # TypeScript
pnpm lint        # ESLint
pnpm test        # Vitest
pnpm build       # production build (96 routes)

# Live smoke tests
uv run python infrastructure/scripts/smoke_e2e.py
```

## Deployment

Target architecture: **Vercel** (web) + **Render** (API + worker) + **Supabase** (Postgres, Auth, Storage) + **Upstash/Redis Cloud**. See `docs/DEPLOYMENT.md` and `infrastructure/scripts/smoke_production_api.py` for the production smoke checklist.

## Documentation

- [Product Requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [AI Architecture](docs/AI_ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Database ERD](docs/DATABASE_ERD.md) · [Schema](docs/DATABASE_SCHEMA.md)
- [Screen Inventory](docs/SCREEN_INVENTORY.md)
- [Security & DPDP Compliance](docs/SECURITY.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Gap Report](docs/GAP_REPORT.md)
