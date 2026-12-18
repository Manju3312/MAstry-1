-- MAstry Student-Recruiter Bridge + Discord Community Seed
-- 1. Add screening_questions JSONB to public.jobs for company-defined application questions
-- 2. Publish pending jobs belonging to verified organizations so they reflect on the student portal
-- 3. Seed default Discord-style communities and channels if none exist yet

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS screening_questions JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Ensure existing jobs from verified organizations are visible in the student portal
UPDATE public.jobs j
SET status = 'published',
    verification_status = 'verified'
FROM public.organizations o
WHERE j.organization_id = o.id
  AND o.verification_status = 'verified'
  AND j.status = 'pending_review';

-- Seed default Discord-like communities if public.communities is currently empty
DO $$
DECLARE
  v_creator uuid;
  v_comm1 uuid;
  v_comm2 uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.communities LIMIT 1) THEN
    SELECT id INTO v_creator FROM public.profiles ORDER BY created_at ASC LIMIT 1;
    IF v_creator IS NOT NULL THEN
      INSERT INTO public.communities (id, name, slug, description, category, visibility, created_by)
      VALUES (
        gen_random_uuid(),
        'MAstry Talent Guild',
        'mastry-talent-guild',
        'Official Discord-style hub for Students, Job Seekers, and Recruiters — ask questions, get resume feedback, and hear about live openings.',
        'Careers',
        'public',
        v_creator
      )
      RETURNING id INTO v_comm1;

      INSERT INTO public.community_members (community_id, user_id, role_name)
      VALUES (v_comm1, v_creator, 'owner')
      ON CONFLICT (community_id, user_id) DO NOTHING;

      INSERT INTO public.community_channels (community_id, name, slug, channel_type, description)
      VALUES
        (v_comm1, 'general', 'general', 'text', 'Welcome lounge for students, employees, and recruiters'),
        (v_comm1, 'job-openings', 'job-openings', 'announcement', 'Recruiters share newly posted roles and hiring updates'),
        (v_comm1, 'resume-reviews', 'resume-reviews', 'text', 'Share ATS wins and get resume tips from peers and recruiters'),
        (v_comm1, 'interview-prep', 'interview-prep', 'text', 'Mock interview questions, DSA, system design, and HR tips'),
        (v_comm1, 'recruiter-ama', 'recruiter-ama', 'text', 'Direct Q&A with hiring teams and employees');

      INSERT INTO public.communities (id, name, slug, description, category, visibility, created_by)
      VALUES (
        gen_random_uuid(),
        'Tech & AI Builders',
        'tech-ai-builders',
        'Peer community for software, AI/ML, product, and engineering builders sharing projects and referrals.',
        'Technology',
        'public',
        v_creator
      )
      RETURNING id INTO v_comm2;

      INSERT INTO public.community_members (community_id, user_id, role_name)
      VALUES (v_comm2, v_creator, 'owner')
      ON CONFLICT (community_id, user_id) DO NOTHING;

      INSERT INTO public.community_channels (community_id, name, slug, channel_type, description)
      VALUES
        (v_comm2, 'general', 'general', 'text', 'Open engineering and AI builder discussions'),
        (v_comm2, 'ai-and-ml', 'ai-and-ml', 'text', 'LLMs, LangGraph, RAG, and ML careers'),
        (v_comm2, 'project-showcase', 'project-showcase', 'text', 'Share GitHub repos, portfolios, and demo links');
    END IF;
  END IF;
END $$;
