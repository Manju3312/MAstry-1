-- MAstry AI knowledge pipeline metadata: original file storage, provenance,
-- processing status and chunk counters for pgvector ingestion.

ALTER TABLE public.ai_knowledge_documents
  ADD COLUMN IF NOT EXISTS filename VARCHAR(300),
  ADD COLUMN IF NOT EXISTS storage_path VARCHAR(500),
  ADD COLUMN IF NOT EXISTS content_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS chunk_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processing_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS processing_error TEXT;

ALTER TABLE public.ai_knowledge_documents
  DROP CONSTRAINT IF EXISTS ai_knowledge_documents_processing_status_check;
ALTER TABLE public.ai_knowledge_documents
  ADD CONSTRAINT ai_knowledge_documents_processing_status_check
  CHECK (processing_status = ANY (ARRAY['pending'::text, 'processing'::text, 'ready'::text, 'partial'::text, 'failed'::text, 'empty'::text]));

CREATE INDEX IF NOT EXISTS ix_ai_kb_processing ON public.ai_knowledge_documents (processing_status);
CREATE INDEX IF NOT EXISTS ix_ai_kb_content_hash ON public.ai_knowledge_documents (content_hash);

-- Private storage bucket for original knowledge files (service-role access only,
-- via the backend; mirrors MAX_KNOWLEDGE_UPLOAD_BYTES / ALLOWED_KNOWLEDGE_EXT in
-- apps/api/app/api/v1/ai.py). Idempotent: safe to re-run.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ai-knowledge',
  'ai-knowledge',
  false,
  5242880,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'text/html'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
