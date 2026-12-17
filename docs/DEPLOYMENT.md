# MAstry™ Deployment Guide (Zero-Docker Managed Infrastructure)

MAstry runs strictly via native processes and managed cloud services — **Docker is not used**.

## 1. Database (Hosted Supabase PostgreSQL)
1. Provision a Supabase project and enable `pgcrypto` and `vector` extensions.
2. Apply SQL migrations in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
3. Alternatively track schema revisions via Alembic (`apps/api/alembic.ini`).

## 2. Backend API & Background Worker (Render Web Service + Render Worker)
Use [render.yaml](file:///c:/Users/manju/OneDrive/MAstry-Complete-Platform/infrastructure/deployment/render.yaml):
- **Web Service (`mastry-api`, `runtime: python`)**
  - Build: `pip install uv && uv sync --frozen`
  - Start: `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT --app-dir apps/api`
  - Health Check: `/health`
- **Background Worker (`mastry-worker`, `runtime: python`)**
  - Build: `pip install uv && uv sync --frozen`
  - Start: `uv run --directory apps/api celery -A apps.worker.main.celery_app worker --loglevel=info`
  - Redis: Configure `REDIS_URL` using Upstash or Redis Cloud TLS URL.

## 3. Frontend (Vercel)
Use [vercel.json](file:///c:/Users/manju/OneDrive/MAstry-Complete-Platform/infrastructure/deployment/vercel.json):
- Install: `pnpm install --frozen-lockfile`
- Build: `pnpm --filter web build`
- Configure `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, and `NEXT_PUBLIC_POSTHOG_KEY`.

## 4. Production Release Checklist
- Set `DEMO_SEED=false` in production API environment variables.
- Configure `JWT_SECRET` (minimum 32 random characters) and `RAZORPAY_WEBHOOK_SECRET`.
- Restrict `WEB_ORIGIN` to the production Vercel / custom Cloudflare domain.
- Verify live readiness with `python infrastructure/monitoring/health_probe.py`.

## 5. Verify the deployed API and real profile persistence

After the Render web service has deployed, copy its exact public service origin
from the Render dashboard (do not guess the hostname). In PowerShell:

```powershell
$env:API_BASE_URL = "https://YOUR-EXACT-RENDER-API-HOST"
$env:MASTRY_SMOKE_TOKEN = Read-Host "Paste a JWT for a student test account"
uv run python infrastructure/scripts/smoke_production_api.py
```

The script verifies that `/health` reports a healthy PostgreSQL connection
targeting the configured Supabase project. With a student JWT, it also performs
an authenticated `PUT /api/v1/profiles/me`, reads the saved JSON back, then
restores the original `social_links` value and verifies the restoration.
The JWT is read from the environment and is never printed. Do not commit it or
paste it into source control.

Without `MASTRY_SMOKE_TOKEN`, the script runs the health/database checks and
skips the authenticated profile test.

To run this check from GitHub Actions after a Render deployment:

1. In the repository, open **Settings → Secrets and variables → Actions**.
2. Add the repository variable `MASTRY_API_BASE_URL` with the exact Render service
   origin copied from the Render dashboard (for example, the service's HTTPS
   origin only; do not append `/health`).
3. Add the repository secret `MASTRY_SMOKE_TOKEN` with a JWT from a dedicated
   student QA account. The secret is optional; without it the workflow checks
   live API health and the Supabase PostgreSQL connection only.
4. Open **Actions → MAstry Production API Smoke → Run workflow** after Render
   finishes deploying.

The workflow is manual so it does not race the Render auto-deploy triggered by
the same Git push.
