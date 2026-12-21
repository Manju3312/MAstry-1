-- 0020_ai_architecture_upgrade.sql
-- Backward-compatible, additive-only columns and indexes for the unified
-- MAstry AI architecture (conversation summaries, edit branching, stream
-- status/idempotency, memory confidence & expiry, usage cost & task type).
-- Zero DROP TABLE or destructive changes.

ALTER TABLE public.ai_conversations
    ADD COLUMN IF NOT EXISTS summary text NULL;

ALTER TABLE public.ai_messages
    ADD COLUMN IF NOT EXISTS parent_message_id uuid NULL REFERENCES public.ai_messages(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS request_id varchar(80) NULL,
    ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'complete';

ALTER TABLE public.ai_messages
    DROP CONSTRAINT IF EXISTS ai_messages_status_check;

ALTER TABLE public.ai_messages
    ADD CONSTRAINT ai_messages_status_check
    CHECK (status IN ('complete', 'incomplete', 'cancelled', 'error'));

CREATE INDEX IF NOT EXISTS ix_ai_messages_request_id
    ON public.ai_messages (request_id)
    WHERE request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_ai_messages_parent_id
    ON public.ai_messages (parent_message_id)
    WHERE parent_message_id IS NOT NULL;

ALTER TABLE public.ai_memory_items
    ADD COLUMN IF NOT EXISTS confidence numeric(3,2) NOT NULL DEFAULT 0.90,
    ADD COLUMN IF NOT EXISTS expires_at timestamptz NULL;

ALTER TABLE public.ai_memory_items
    DROP CONSTRAINT IF EXISTS ai_memory_items_confidence_check;

ALTER TABLE public.ai_memory_items
    ADD CONSTRAINT ai_memory_items_confidence_check
    CHECK (confidence >= 0 AND confidence <= 1);

CREATE INDEX IF NOT EXISTS ix_ai_memory_user_expires
    ON public.ai_memory_items (user_id, expires_at)
    WHERE expires_at IS NOT NULL;

ALTER TABLE public.ai_usage_logs
    ADD COLUMN IF NOT EXISTS estimated_cost_usd numeric(10,6) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS task_type varchar(40) NULL;
