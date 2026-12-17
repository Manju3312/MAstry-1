-- MAstry alignment migration for 5-role verification workflows, private bucket limits,
-- and organization member suspension state.

ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_status_check;

ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_status_check
  CHECK (status = ANY (ARRAY['active'::text, 'pending'::text, 'rejected'::text, 'suspended'::text]));

UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf','image/jpeg','image/png','image/webp']
WHERE id IN ('profile-verification-private', 'organization-verification-private', 'job-verification-private');

CREATE OR REPLACE FUNCTION private.add_organization_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_account_type text;
  v_role text;
  v_status text;
BEGIN
  SELECT p.account_type
    INTO v_account_type
    FROM public.profiles AS p
   WHERE p.id = NEW.created_by;

  v_role := CASE
    WHEN NEW.kind = 'institution' THEN 'institution_admin'
    WHEN NEW.kind = 'employer' AND v_account_type = 'recruiter' THEN 'recruiter'
    ELSE 'employer_admin'
  END;

  v_status := CASE
    WHEN NEW.verification_status = 'verified' THEN 'active'
    ELSE 'pending'
  END;

  INSERT INTO public.organization_members (organization_id, user_id, role, status)
  VALUES (NEW.id, NEW.created_by, v_role, v_status)
  ON CONFLICT (organization_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = EXCLUDED.status;
  RETURN NEW;
END;
$function$;
