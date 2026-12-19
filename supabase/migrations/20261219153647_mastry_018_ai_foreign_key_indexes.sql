-- Index foreign-key columns reported by Supabase's performance advisor.
CREATE INDEX IF NOT EXISTS ix_ai_cover_letters_job_id
    ON public.ai_cover_letters (job_id);
CREATE INDEX IF NOT EXISTS ix_ai_cover_letters_resume_id
    ON public.ai_cover_letters (resume_id);
CREATE INDEX IF NOT EXISTS ix_ai_tool_execution_logs_conversation_id
    ON public.ai_tool_execution_logs (conversation_id);
