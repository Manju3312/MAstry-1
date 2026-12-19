-- 0019_agent_approval_security.sql
-- Non-destructive hardening of public.agent_approvals to enforce exact
-- payload-bound explicit student consent, expiry, invalidation, and
-- verified application linkage before submission.

ALTER TABLE public.agent_approvals
    ADD COLUMN IF NOT EXISTS payload_hash varchar(64),
    ADD COLUMN IF NOT EXISTS expires_at timestamptz,
    ADD COLUMN IF NOT EXISTS application_id uuid NULL REFERENCES public.applications(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS invalidated_reason text NULL;

ALTER TABLE public.agent_approvals
    DROP CONSTRAINT IF EXISTS agent_approvals_status_check;

ALTER TABLE public.agent_approvals
    ADD CONSTRAINT agent_approvals_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'submitted', 'expired', 'invalidated'));

CREATE INDEX IF NOT EXISTS ix_agent_approvals_user_status
    ON public.agent_approvals (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_agent_approvals_application_id
    ON public.agent_approvals (application_id)
    WHERE application_id IS NOT NULL;
