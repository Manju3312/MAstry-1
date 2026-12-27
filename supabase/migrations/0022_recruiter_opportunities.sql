-- 0022_recruiter_opportunities.sql
-- Adds optional ownership columns to public.opportunities so verified recruiters
-- can publish, update, publish/unpublish, and delete Internships, Hackathons,
-- Fellowships, and Scholarships owned by their organization.

ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_opportunities_org
  ON public.opportunities(organization_id, published, created_at DESC);
