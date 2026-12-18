-- MAstry 2-Role (Student & Recruiter) + Professional Email + Unified AI Alignment
-- 1. Enforce personal webmail domain rejection for Recruiter role requests at the DB/Auth trigger level
-- 2. Restrict self-signup auth trigger metadata to 'student' and 'recruiter'
-- 3. Align AI Knowledge Base document with 2-role + one unified AI + no pricing product model

CREATE OR REPLACE FUNCTION private.is_personal_email_domain(p_email text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT lower(split_part(trim(coalesce(p_email, '')), '@', 2)) = ANY (ARRAY[
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.co.in',
    'yahoo.in',
    'ymail.com',
    'rocketmail.com',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'msn.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'proton.me',
    'protonmail.com',
    'pm.me',
    'rediffmail.com',
    'aol.com',
    'zoho.com',
    'gmx.com',
    'mail.com',
    'yandex.com',
    'tutanota.com',
    'fastmail.com'
  ]);
$$;

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_raw_role text;
  v_requested_role text;
  v_student_role_id uuid;
BEGIN
  v_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );

  v_raw_role := lower(trim(COALESCE(
    NEW.raw_user_meta_data ->> 'requested_role',
    NEW.raw_user_meta_data ->> 'account_type',
    ''
  )));

  -- Only two login/signup roles: student (default) and recruiter (requires professional email)
  v_requested_role := CASE
    WHEN v_raw_role IN ('recruiter', 'employer', 'employer_admin') THEN 'recruiter'
    ELSE NULL
  END;

  IF v_requested_role = 'recruiter' AND private.is_personal_email_domain(NEW.email) THEN
    RAISE EXCEPTION 'Recruiter accounts must use a professional or company email domain (personal webmail is not allowed).'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, account_type, email_verified
  )
  VALUES (
    NEW.id, NEW.email, v_name, 'student',
    (NEW.email_confirmed_at IS NOT NULL)
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        email_verified = EXCLUDED.email_verified;

  SELECT r.id
    INTO v_student_role_id
  FROM public.roles AS r
  WHERE r.name = 'student'
  LIMIT 1;

  IF v_student_role_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role_id, status)
    VALUES (NEW.id, v_student_role_id, 'active')
    ON CONFLICT (user_id, role_id) DO NOTHING;
  END IF;

  IF v_requested_role IS NOT NULL THEN
    INSERT INTO public.account_role_requests (user_id, requested_role, status)
    VALUES (NEW.id, v_requested_role, 'pending')
    ON CONFLICT (user_id, requested_role) WHERE status = 'pending'
    DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.add_organization_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
    ELSE 'recruiter'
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
$$;

-- Update Getting Started knowledge document for 2-role + 1 unified AI + no pricing
UPDATE public.ai_knowledge_documents
SET content_text = 'MAstry is a two-role career and hiring platform connecting Students and Recruiters. Students sign up with any email to discover verified jobs, track applications, and use the single unified MAstry AI for resume building, ATS analysis, tailoring, mock interviews, job matching, and career roadmaps. Recruiters must sign up with a professional company email domain (personal webmail like Gmail or Yahoo is not permitted) and go through organization verification before posting live jobs and managing applicant pipelines with MAstry AI.',
    updated_at = now()
WHERE title = 'Getting Started with MAstry';
