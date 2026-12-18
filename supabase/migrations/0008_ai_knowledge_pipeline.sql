-- MAstry AI knowledge pipeline metadata: original file storage, provenance,
-- processing status and chunk counters for pgvector ingestion.

ALTER TABLE public.ai_knowledge_documents
  ADD COLUMN IF NOT EXISTS filename VARCHAR(300),
  ADD COLUMN IF NOT EXISTS storage_path VARCHAR(500),
  ADD COLUMN IF NOT EXISTS content_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS chunk_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processing_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS processing_error TEXT;

CREATE INDEX IF NOT EXISTS ix_ai_kb_processing ON public.ai_knowledge_documents (processing_status);
