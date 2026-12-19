-- Migration 0015: MAstry AI Specialist Agents, Personal Memory, Learning Progress,
-- Practice Tests, and Cover Letters. Strictly additive & non-destructive with strict RLS.

-- 1. Track specialist agent ID on existing conversations & messages
ALTER TABLE public.ai_conversations
  ADD COLUMN IF NOT EXISTS agent_id text NOT NULL DEFAULT 'orchestrator';

ALTER TABLE public.ai_messages
  ADD COLUMN IF NOT EXISTS agent_id text;

CREATE INDEX IF NOT EXISTS ix_ai_conversations_user_agent
  ON public.ai_conversations (user_id, agent_id, updated_at DESC);

-- 2. Candidate-isolated long-term AI Personal Memory
CREATE TABLE IF NOT EXISTS public.ai_memory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'goal',
  memory_key text NOT NULL,
  memory_value text NOT NULL,
  provenance text NOT NULL DEFAULT 'user_stated'
    CHECK (provenance IN ('verified', 'user_stated', 'inferred')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ai_memory_user_active
  ON public.ai_memory_items (user_id, is_active, updated_at DESC);

-- 3. AI Tutor & Learning Progress
CREATE TABLE IF NOT EXISTS public.ai_learning_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL,
  mode text NOT NULL DEFAULT 'beginner'
    CHECK (mode IN ('beginner', 'intermediate', 'advanced', 'exam', 'interview', 'project')),
  mastery_percent integer NOT NULL DEFAULT 0 CHECK (mastery_percent >= 0 AND mastery_percent <= 100),
  completed_lessons jsonb NOT NULL DEFAULT '[]'::jsonb,
  weak_areas jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_studied_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ai_learning_user_updated
  ON public.ai_learning_progress (user_id, updated_at DESC);

-- 4. AI Exam Prep Practice Tests & Evaluations
CREATE TABLE IF NOT EXISTS public.ai_practice_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL,
  exam_pattern text NOT NULL DEFAULT 'mcq',
  difficulty text NOT NULL DEFAULT 'intermediate',
  questions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  answers_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluation_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  score integer,
  status text NOT NULL DEFAULT 'generated'
    CHECK (status IN ('generated', 'submitted', 'evaluated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS ix_ai_practice_tests_user_created
  ON public.ai_practice_tests (user_id, created_at DESC);

-- 5. AI Cover Letters
CREATE TABLE IF NOT EXISTS public.ai_cover_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  resume_id uuid REFERENCES public.resumes(id) ON DELETE SET NULL,
  company_name text NOT NULL,
  job_title text NOT NULL,
  content_markdown text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ai_cover_letters_user_updated
  ON public.ai_cover_letters (user_id, updated_at DESC);

-- 6. Strict RLS on all new AI tables (self-only access per user)
ALTER TABLE public.ai_memory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_practice_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_cover_letters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_memory_self ON public.ai_memory_items;
CREATE POLICY ai_memory_self ON public.ai_memory_items
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS ai_learning_self ON public.ai_learning_progress;
CREATE POLICY ai_learning_self ON public.ai_learning_progress
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS ai_practice_tests_self ON public.ai_practice_tests;
CREATE POLICY ai_practice_tests_self ON public.ai_practice_tests
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS ai_cover_letters_self ON public.ai_cover_letters;
CREATE POLICY ai_cover_letters_self ON public.ai_cover_letters
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
