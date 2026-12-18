-- Migration 0014: Job application requirements, typed custom questions, application snapshots & RLS
-- Strictly additive & non-destructive: reuses existing jobs, applications, application_answers,
-- student_profiles, profiles, educations, experiences, user_skills, projects, certifications, resumes.

-- 1. Optional academic fields on existing student_profiles
ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS current_semester text,
  ADD COLUMN IF NOT EXISTS has_backlogs boolean;

-- 2. Recruiter-configurable application requirements JSONB on existing jobs
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS application_requirements jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 3. Typed custom questions table for recruiter Custom Questions Builder
CREATE TABLE IF NOT EXISTS public.job_application_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  question_description text,
  question_type text NOT NULL CHECK (
    question_type IN (
      'short_answer',
      'long_answer',
      'yes_no',
      'single_select',
      'multiple_select',
      'number',
      'url',
      'date'
    )
  ),
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_required boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_job_app_questions_job_order
  ON public.job_application_questions (job_id, display_order);

-- 4. Direct resume_id FK and immutable snapshot on existing applications
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS resume_id uuid REFERENCES public.resumes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS application_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS ix_applications_resume_id
  ON public.applications (resume_id);

-- 5. Historical question link & snapshot on existing application_answers
ALTER TABLE public.application_answers
  ADD COLUMN IF NOT EXISTS question_id uuid REFERENCES public.job_application_questions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS question_text_snapshot text,
  ADD COLUMN IF NOT EXISTS answer_json jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS ix_application_answers_question_id
  ON public.application_answers (question_id);

UPDATE public.application_answers
SET question_text_snapshot = question_text
WHERE question_text_snapshot IS NULL;

-- 6. Idempotent backfill: move existing string screening_questions into job_application_questions
INSERT INTO public.job_application_questions (job_id, question_text, question_type, options, is_required, display_order)
SELECT
  j.id,
  btrim(q.val),
  'long_answer',
  '[]'::jsonb,
  true,
  (q.ord - 1)::integer
FROM public.jobs j
CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(j.screening_questions, '[]'::jsonb)) WITH ORDINALITY AS q(val, ord)
WHERE btrim(q.val) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.job_application_questions jq WHERE jq.job_id = j.id
  );

-- 7. Strict RLS on job_application_questions
ALTER TABLE public.job_application_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS job_app_questions_read ON public.job_application_questions;
CREATE POLICY job_app_questions_read
  ON public.job_application_questions
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_application_questions.job_id
        AND (
          (j.status = 'published' AND j.verification_status = 'verified')
          OR EXISTS (
            SELECT 1 FROM public.organization_members om
            WHERE om.organization_id = j.organization_id
              AND om.user_id = (SELECT auth.uid())
              AND om.status = 'active'
          )
        )
    )
  );

DROP POLICY IF EXISTS job_app_questions_insert ON public.job_application_questions;
CREATE POLICY job_app_questions_insert
  ON public.job_application_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.jobs j
      JOIN public.organization_members om ON om.organization_id = j.organization_id
      WHERE j.id = job_application_questions.job_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS job_app_questions_update ON public.job_application_questions;
CREATE POLICY job_app_questions_update
  ON public.job_application_questions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      JOIN public.organization_members om ON om.organization_id = j.organization_id
      WHERE j.id = job_application_questions.job_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.jobs j
      JOIN public.organization_members om ON om.organization_id = j.organization_id
      WHERE j.id = job_application_questions.job_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS job_app_questions_delete ON public.job_application_questions;
CREATE POLICY job_app_questions_delete
  ON public.job_application_questions
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      JOIN public.organization_members om ON om.organization_id = j.organization_id
      WHERE j.id = job_application_questions.job_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

-- 8. Ensure explicit self-only INSERT policies on applications & application_answers
DROP POLICY IF EXISTS applications_self_insert ON public.applications;
CREATE POLICY applications_self_insert
  ON public.applications
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS applications_self_update_draft ON public.applications;
CREATE POLICY applications_self_update_draft
  ON public.applications
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status IN ('draft', 'submitted'))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS application_answers_self_insert ON public.application_answers;
CREATE POLICY application_answers_self_insert
  ON public.application_answers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_answers.application_id
        AND a.user_id = (SELECT auth.uid())
    )
  );

-- 9. Add job_application_questions to Supabase Realtime publication
ALTER TABLE public.job_application_questions REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'job_application_questions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.job_application_questions;
  END IF;
END $$;
