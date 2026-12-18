-- Complete MAstry AI Knowledge & Assistant Pipeline hardening for Supabase PostgreSQL.
-- Ensures defaults, integrity checks, updated_at triggers, HNSW vector index,
-- GIN full-text index, and category-capable ai_search_chunks RPC.

ALTER TABLE public.ai_conversations
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN title SET DEFAULT 'New conversation',
  ALTER COLUMN role_context SET DEFAULT 'student',
  ALTER COLUMN status SET DEFAULT 'active',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.ai_messages
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN sources_json SET DEFAULT '[]'::json,
  ALTER COLUMN prompt_tokens SET DEFAULT 0,
  ALTER COLUMN completion_tokens SET DEFAULT 0,
  ALTER COLUMN latency_ms SET DEFAULT 0,
  ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE public.ai_feedback
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE public.ai_usage_logs
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN prompt_tokens SET DEFAULT 0,
  ALTER COLUMN completion_tokens SET DEFAULT 0,
  ALTER COLUMN latency_ms SET DEFAULT 0,
  ALTER COLUMN status SET DEFAULT 'ok',
  ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE public.ai_knowledge_documents
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN category SET DEFAULT 'product',
  ALTER COLUMN version SET DEFAULT 1,
  ALTER COLUMN status SET DEFAULT 'draft',
  ALTER COLUMN content_text SET DEFAULT '',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();

UPDATE public.ai_knowledge_documents
SET status = 'draft'
WHERE status NOT IN ('draft', 'published', 'archived');

UPDATE public.ai_knowledge_documents
SET processing_status = 'pending'
WHERE processing_status NOT IN ('pending', 'processing', 'ready', 'partial', 'failed', 'empty');

ALTER TABLE public.ai_knowledge_documents
  DROP CONSTRAINT IF EXISTS ai_knowledge_documents_status_check,
  ADD CONSTRAINT ai_knowledge_documents_status_check
    CHECK (status IN ('draft', 'published', 'archived'));

ALTER TABLE public.ai_knowledge_documents
  DROP CONSTRAINT IF EXISTS ai_knowledge_documents_processing_status_check,
  ADD CONSTRAINT ai_knowledge_documents_processing_status_check
    CHECK (processing_status IN ('pending', 'processing', 'ready', 'partial', 'failed', 'empty'));

ALTER TABLE public.ai_knowledge_documents
  DROP CONSTRAINT IF EXISTS ai_knowledge_documents_category_check,
  ADD CONSTRAINT ai_knowledge_documents_category_check
    CHECK (category IN ('product', 'student', 'recruiter', 'company', 'institution', 'jobs', 'assessment', 'interview', 'policies', 'admin'));

ALTER TABLE public.ai_feedback
  DROP CONSTRAINT IF EXISTS ai_feedback_rating_check,
  ADD CONSTRAINT ai_feedback_rating_check CHECK (rating IN ('up', 'down'));

ALTER TABLE public.ai_messages
  DROP CONSTRAINT IF EXISTS ai_messages_role_check,
  ADD CONSTRAINT ai_messages_role_check CHECK (role IN ('user', 'assistant', 'system', 'tool'));

ALTER TABLE public.ai_conversations
  DROP CONSTRAINT IF EXISTS ai_conversations_status_check,
  ADD CONSTRAINT ai_conversations_status_check CHECK (status IN ('active', 'archived'));

ALTER TABLE public.ai_usage_logs
  DROP CONSTRAINT IF EXISTS ai_usage_logs_status_check,
  ADD CONSTRAINT ai_usage_logs_status_check CHECK (status IN ('ok', 'error', 'rate_limited'));

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_knowledge_documents_updated_at ON public.ai_knowledge_documents;
CREATE TRIGGER trg_ai_knowledge_documents_updated_at
  BEFORE UPDATE ON public.ai_knowledge_documents
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- HNSW works accurately from 1 chunk upward (unlike IVFFlat with lists=100)
DROP INDEX IF EXISTS public.ix_ai_chunks_embedding;
CREATE INDEX IF NOT EXISTS ix_ai_chunks_embedding_hnsw
  ON public.ai_knowledge_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WHERE embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_ai_chunks_content_fts
  ON public.ai_knowledge_chunks
  USING gin (to_tsvector('english', content));

DROP FUNCTION IF EXISTS public.ai_search_chunks(extensions.vector, integer);

CREATE OR REPLACE FUNCTION public.ai_search_chunks(
  query_embedding extensions.vector(768),
  match_count integer DEFAULT 8,
  category_filter text DEFAULT NULL
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  doc_title varchar,
  doc_category varchar,
  doc_version integer,
  content text,
  page_number integer,
  section varchar,
  similarity double precision
)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT
    c.id AS chunk_id,
    c.document_id,
    d.title AS doc_title,
    d.category AS doc_category,
    d.version AS doc_version,
    c.content,
    c.page_number,
    c.section,
    1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.ai_knowledge_chunks c
  JOIN public.ai_knowledge_documents d ON d.id = c.document_id
  WHERE d.status = 'published'
    AND c.embedding IS NOT NULL
    AND (category_filter IS NULL OR d.category = category_filter)
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$function$;
