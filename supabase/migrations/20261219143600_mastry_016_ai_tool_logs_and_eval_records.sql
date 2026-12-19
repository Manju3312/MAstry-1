-- MAstry AI observability: tool execution audit and evaluation results.

CREATE TABLE IF NOT EXISTS public.ai_tool_execution_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
    agent_id varchar(60),
    tool_name varchar(80) NOT NULL,
    args_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    status varchar(20) NOT NULL DEFAULT 'ok'
        CHECK (status IN ('ok', 'denied', 'error')),
    result_summary text,
    latency_ms integer NOT NULL DEFAULT 0,
    error text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_ai_tool_logs_tool_created
    ON public.ai_tool_execution_logs (tool_name, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_ai_tool_logs_user_created
    ON public.ai_tool_execution_logs (user_id, created_at DESC);
ALTER TABLE public.ai_tool_execution_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_tool_logs_owner_insert ON public.ai_tool_execution_logs;
CREATE POLICY ai_tool_logs_owner_insert ON public.ai_tool_execution_logs
    FOR INSERT TO authenticated
    WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS ai_tool_logs_owner_select ON public.ai_tool_execution_logs;
CREATE POLICY ai_tool_logs_owner_select ON public.ai_tool_execution_logs
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.ai_evaluation_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    run_label varchar(120) NOT NULL,
    dataset_version varchar(80),
    model varchar(80),
    rag_hit_rate numeric,
    safety_pass_rate numeric,
    judge_avg_score numeric,
    router_accuracy numeric,
    avg_latency_ms integer NOT NULL DEFAULT 0,
    cases_count integer NOT NULL DEFAULT 0,
    details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_ai_eval_records_created
    ON public.ai_evaluation_records (created_at DESC);
ALTER TABLE public.ai_evaluation_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_eval_records_authenticated_read ON public.ai_evaluation_records;
CREATE POLICY ai_eval_records_authenticated_read ON public.ai_evaluation_records
    FOR SELECT TO authenticated
    USING (true);
