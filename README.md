# MAstry™ — Learn · Skill · Apply · Get Hired

AI-powered Career, Recruitment, and Student Community Ecosystem for India.

> **Infrastructure Rule:** 100% Native execution and managed cloud services (Vercel, Render, Supabase, Upstash/Redis Cloud). **Zero Docker / Zero containers.**

## Quick Start (Native Windows / macOS / Linux)

```powershell
# 1. Install Node workspace dependencies
pnpm install

# 2. Install Python dependencies with uv
uv sync

# 3. Run Frontend (http://localhost:3000) + Backend API (http://localhost:8000)
.\start.ps1
```

Or run manually:
- Backend API: `uv run uvicorn app.main:app --reload --app-dir apps/api`
- Frontend Web: `pnpm --filter web dev`
- Background Worker (with `REDIS_URL`): `uv run celery -A apps.worker.main.celery worker --beat --loglevel=INFO`
- Tests: `uv run pytest`

## Demo Credentials (Local Development Seed)
| Role | Email | Password |
|---|---|---|
| Student | `student@mastry.in` | `Demo@12345` |
| Recruiter | `recruiter@mastry.in` | `Demo@12345` |
| Campus / TPO | `tpo@mastry.in` | `Demo@12345` |
| Platform Admin | `admin@mastry.in` | `Demo@12345` |

## Documentation
- [Gap Report](docs/GAP_REPORT.md)
- [Database ERD](docs/DATABASE_ERD.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Screen Inventory](docs/SCREEN_INVENTORY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [AI Architecture](docs/AI_ARCHITECTURE.md)
- [Security & DPDP](docs/SECURITY.md)
