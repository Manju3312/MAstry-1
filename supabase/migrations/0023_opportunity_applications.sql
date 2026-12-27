-- 0023_opportunity_applications.sql
-- Native in-platform applications for Hackathons, Scholarships, Fellowships, and Internships.
-- Every application links directly to the Opportunity and its owning Organization so the
-- uploading recruiter receives real-time updates, notifications, and review controls.

CREATE TABLE IF NOT EXISTS public.opportunity_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES public.resumes(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  college_or_company text,
  portfolio_url text,
  motivation text,
  status text NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'under_review', 'shortlisted', 'selected', 'rejected', 'withdrawn')
  ),
  recruiter_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_opportunity_application_user UNIQUE (opportunity_id, user_id)
);

CREATE INDEX IF NOT EXISTS ix_opp_apps_opportunity ON public.opportunity_applications(opportunity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_opp_apps_org ON public.opportunity_applications(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_opp_apps_user ON public.opportunity_applications(user_id, created_at DESC);

ALTER TABLE public.opportunity_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opp_apps_owner_select ON public.opportunity_applications;
CREATE POLICY opp_apps_owner_select ON public.opportunity_applications
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = opportunity_applications.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );
