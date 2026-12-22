REVOKE ALL ON FUNCTION public.staff_call_reach(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_call_reach(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.staff_call_reach(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT CASE
    -- Using the website or the phone app right now.
    WHEN EXISTS (
      SELECT 1 FROM public.user_presence p
      WHERE p.user_id = _user_id
        AND p.status IS DISTINCT FROM 'offline'
        AND p.last_seen > now() - interval '150 seconds'
    ) THEN 'online'
    -- Signed in on a phone that can be rung while the app is closed.
    WHEN EXISTS (SELECT 1 FROM public.device_tokens d WHERE d.user_id = _user_id) THEN 'phone'
    ELSE 'offline'
  END;
$function$;