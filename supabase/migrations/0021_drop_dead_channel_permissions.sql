-- Remove dead channel_permissions table: it had zero code references and no data.
-- messages_public_read referenced it only for a "no permission overrides" check
-- that is always true while the table is empty, so the policy is recreated
-- without it. All other empty tables back live API features and are kept.

DROP POLICY IF EXISTS messages_public_read ON public.messages;
DROP TABLE IF EXISTS public.channel_permissions;

CREATE POLICY messages_public_read ON public.messages
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.community_channels ch
    JOIN public.communities c ON c.id = ch.community_id
    WHERE ch.id = messages.channel_id
      AND c.visibility = 'public'
  ));

-- private.can_access_channel is used by private.can_access_message, which backs
-- several RLS policies. With channel_permissions gone, channel access reduces to
-- "public community or member".
CREATE OR REPLACE FUNCTION private.can_access_channel(_channel_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT _channel_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.community_channels AS ch
    JOIN public.communities AS c ON c.id = ch.community_id
    LEFT JOIN public.community_members AS cm
      ON cm.community_id = c.id
     AND cm.user_id = (SELECT auth.uid())
    WHERE ch.id = _channel_id
      AND (c.visibility = 'public' OR cm.user_id IS NOT NULL)
  );
$function$;
