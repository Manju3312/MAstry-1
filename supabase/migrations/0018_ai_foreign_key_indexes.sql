-- Add indexes for foreign-key columns previously reported by Supabase advisors.
-- IF NOT EXISTS makes this safe to apply where these indexes were already created.
CREATE INDEX IF NOT EXISTS ix_ai_cover_letters_job_id
    ON public.ai_cover_letters (job_id);
CREATE INDEX IF NOT EXISTS ix_ai_cover_letters_resume_id
    ON public.ai_cover_letters (resume_id);
CREATE INDEX IF NOT EXISTS ix_ai_tool_execution_logs_conversation_id
    ON public.ai_tool_execution_logs (conversation_id);
