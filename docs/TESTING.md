# MAstry™ Testing Strategy & Verification Commands

## 1. Backend Test Suites (`pytest`)
Located in `apps/api/tests/`:
- `test_platform_e2e.py`: Public endpoints, LangGraph AI Career Agent approval-gated submission, employer verification gating, campus student consent privacy enforcement, community messaging, Razorpay order creation, mock interviews, and admin governance.
- `test_ai_guardrails.py`: Tool-call allowlist enforcement, default resume non-fabrication & version separation, prompt-injection resistance, and mandatory approval/rejection gate.
- `test_security_and_billing.py`: RBAC privilege-escalation checks (`401`/`403`), Razorpay HMAC-SHA256 webhook signature verification, DPDP minor/guardian rule & account erasure, support ticket API.
- `test_migrations_and_sql.py`: Zero-Docker compliance check and Supabase PostgreSQL schema/RLS validation.

Run all backend tests natively:
```powershell
uv run pytest -q
```

## 2. Frontend Tests, Typechecking & Production Build
- **Unit & component tests (Vitest + React Testing Library):** `pnpm --filter web test`
- **TypeScript typecheck:** `pnpm --filter web typecheck`
- **Next.js production build:** `pnpm --filter web build`

## 3. Live Local Smoke Verification
With both backend and frontend running via `python infrastructure/scripts/run_local.py`:
```powershell
uv run python infrastructure/scripts/smoke_e2e.py
```
