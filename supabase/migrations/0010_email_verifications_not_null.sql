-- Align email_verifications.email with the SQLAlchemy model (NOT NULL).
-- Backfill legacy rows that were inserted before the column was enforced,
-- resolving the address from the owning profile.

UPDATE public.email_verifications ev
SET email = p.email
FROM public.profiles p
WHERE ev.email IS NULL
  AND p.id = ev.user_id
  AND p.email IS NOT NULL;

ALTER TABLE public.email_verifications
  ALTER COLUMN email SET NOT NULL;
