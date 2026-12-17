-- MAstry email infrastructure migration:
-- OTP hardening columns, expanded notification preferences, and email delivery logs.

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS job_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS application_updates BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS interview_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recruiter_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS announcements BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS security_alerts BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.email_verifications
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email VARCHAR(320);

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_email VARCHAR(320) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'transactional',
  subject VARCHAR(300) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  provider VARCHAR(30),
  provider_message_id VARCHAR(120),
  error TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  idempotency_key VARCHAR(120),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_email_logs_idem ON public.email_logs (idempotency_key);
CREATE INDEX IF NOT EXISTS ix_email_logs_user ON public.email_logs (user_id, created_at);

-- Email logs contain delivery metadata only (no OTPs/secrets). Restrict direct
-- client access; the backend service role accesses them.
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_logs_service_only ON public.email_logs;
CREATE POLICY email_logs_service_only ON public.email_logs
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);
