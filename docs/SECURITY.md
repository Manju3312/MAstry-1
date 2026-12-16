# MAstry™ — Security, RBAC & DPDP Compliance

1. **Authentication & RBAC**: Signed JWT / Supabase JWT verification (`Authorization: Bearer` + `sb-access-token` cookie). Server-side role checks enforce `student`, `recruiter`, `institution_admin`, and `admin` boundaries.
2. **Organisation Verification Gate**: Employer and institution accounts stay `pending` until an admin approves `organization_verifications`. Unverified employers cannot publish public listings.
3. **Institution Privacy Boundary**: College portals cannot inspect a student's private resumes or external applications without explicit student consent (`institution_members.consent_granted`).
4. **PostgreSQL RLS**: Row-level security policies in `supabase/migrations/0002_rls_policies.sql` isolate personal records, private community channels, and recruiter org rows.
5. **Indian DPDP Act & Rules**: Explicit `user_consents` tracking, minor/guardian email flag, data export, and account deletion workflow (`DELETE /api/v1/users/me`).
6. **Payment & Upload Security**: Razorpay HMAC-SHA256 webhook verification; strict PDF/DOCX/TXT extension, size (`MAX_UPLOAD_MB`), and filename sanitization (`Path(name).name`).
