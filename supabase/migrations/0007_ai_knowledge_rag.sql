-- MAstry AI RAG migration: chunked knowledge embeddings in pgvector.
-- Embedding model: gemini-embedding-001 @ 768 dims (MRL outputDimensionality).
-- Never mix with jobs.embedding (vector(1536), different model/space).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.ai_knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.ai_knowledge_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  embedding vector(768),
  embedding_model VARCHAR(80),
  page_number INTEGER,
  section VARCHAR(200),
  token_estimate INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS ix_ai_chunks_doc ON public.ai_knowledge_chunks (document_id);
CREATE INDEX IF NOT EXISTS ix_ai_chunks_hash ON public.ai_knowledge_chunks (content_hash);
CREATE INDEX IF NOT EXISTS ix_ai_chunks_embedding ON public.ai_knowledge_chunks
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)
  WHERE embedding IS NOT NULL;

-- Cosine-distance search restricted to chunks of published documents.
CREATE OR REPLACE FUNCTION public.ai_search_chunks(query_embedding vector(768), match_count integer DEFAULT 8)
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
LANGUAGE sql STABLE
AS $$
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
  WHERE d.status = 'published' AND c.embedding IS NOT NULL
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

ALTER TABLE public.ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_chunks_admin_only ON public.ai_knowledge_chunks;
CREATE POLICY ai_chunks_admin_only ON public.ai_knowledge_chunks
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);
