# MAstry™ API Reference (`/api/v1`)

All authenticated API routes use `/api/v1` and accept either HTTP-only cookie (`sb-access-token`) or `Authorization: Bearer <jwt>` header.

Interactive OpenAPI documentation is automatically served by FastAPI at `/docs` and `/redoc`.

## Endpoint Modules
- **`/api/v1/auth`**: `signup`, `login`, `logout`, `otp/send`, `otp/verify`, `forgot-password`, `reset-password`, `me`
- **`/api/v1/profiles`**: `GET/PUT/DELETE /me`, `GET /me/growth`
- **`/api/v1/jobs` & `/api/v1/opportunities` & `/api/v1/stats/public`**: Searchable verified marketplace, job detail by slug/id, save/unsave toggle
- **`/api/v1/resumes`**: Upload PDF/DOCX/TXT default resume, set default, list resumes & tailored versions, ATS analyzer (`analyze`), job-specific tailoring (`tailor`)
- **`/api/v1/agent`**: Start LangGraph run (`POST /runs`), inspect runs & steps (`GET /runs`, `GET /runs/{id}`), pending approval queue, explicit approve (`POST /approvals/{id}/approve` with `Idempotency-Key`) and reject (`POST /approvals/{id}/reject`)
- **`/api/v1/applications`**: List applications, inspect status timeline, native verified submit (`POST /jobs/{id}/apply`), withdraw (`POST /{id}/withdraw`)
- **`/api/v1/communities` & `/channels` & `/messages`**: Server CRUD, membership join/leave, private-channel access guard, channel/DM messaging, reactions, events, moderation reporting
- **`/api/v1/recruiter`**: Verified-org guarded overview, company updates & verification proof, jobs CRUD, applicant details & screening answers, stage movement, notes, interviews, team invites, funnel analytics
- **`/api/v1/campus`**: Student invites, student DPDP consent response (`GET /invitations`, `POST /invitations/{id}/respond`), consent-guarded student inspection, placement campaigns, announcements, reports
- **`/api/v1/admin`**: Overview, organizations verification decision, jobs moderation decision, user suspension/activation, report resolution, communities list, subscriptions & payments, audit logs
- **`/api/v1/billing` & `/notifications` & `/interviews` & `/support`**: Plans catalog, Razorpay order creation, HMAC-SHA256 webhook verification, notifications, mock interview practice & scoring, support tickets
