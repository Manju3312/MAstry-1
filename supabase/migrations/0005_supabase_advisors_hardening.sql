-- Supabase security & performance hardening aligned with live advisors:
-- 1. Pin search_path on ai_search_chunks
-- 2. Wrap auth.uid() in (SELECT auth.uid()) inside AI RLS policies
-- 3. Drop duplicate index ix_email_logs_idem
-- 4. Add covering indexes for foreign keys across verification/AI tables

ALTER FUNCTION public.ai_search_chunks(extensions.vector, integer)
  SET search_path = public, extensions;

DROP POLICY IF EXISTS ai_conversations_own ON public.ai_conversations;
CREATE POLICY ai_conversations_own ON public.ai_conversations
  AS PERMISSIVE FOR ALL TO public
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS ai_messages_own ON public.ai_messages;
CREATE POLICY ai_messages_own ON public.ai_messages
  AS PERMISSIVE FOR ALL TO public
  USING (
    conversation_id IN (
      SELECT ai_conversations.id FROM public.ai_conversations
      WHERE ai_conversations.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    conversation_id IN (
      SELECT ai_conversations.id FROM public.ai_conversations
      WHERE ai_conversations.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS ai_feedback_own ON public.ai_feedback;
CREATE POLICY ai_feedback_own ON public.ai_feedback
  AS PERMISSIVE FOR ALL TO public
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS ai_usage_own ON public.ai_usage_logs;
CREATE POLICY ai_usage_own ON public.ai_usage_logs
  AS PERMISSIVE FOR ALL TO public
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP INDEX IF EXISTS public.ix_email_logs_idem;

CREATE INDEX IF NOT EXISTS ix_account_role_requests_org ON public.account_role_requests (organization_id);
CREATE INDEX IF NOT EXISTS ix_account_role_requests_reviewed_by ON public.account_role_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS ix_ai_feedback_message ON public.ai_feedback (message_id);
CREATE INDEX IF NOT EXISTS ix_ai_feedback_user ON public.ai_feedback (user_id);
CREATE INDEX IF NOT EXISTS ix_ai_knowledge_documents_uploaded_by ON public.ai_knowledge_documents (uploaded_by);
CREATE INDEX IF NOT EXISTS ix_ai_usage_logs_conversation ON public.ai_usage_logs (conversation_id);
CREATE INDEX IF NOT EXISTS ix_job_verifications_submitted_by ON public.job_verifications (submitted_by);
CREATE INDEX IF NOT EXISTS ix_profile_verifications_institution ON public.profile_verifications (institution_id);
CREATE INDEX IF NOT EXISTS ix_profile_verifications_reviewed_by ON public.profile_verifications (reviewed_by);
