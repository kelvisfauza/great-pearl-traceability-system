CREATE OR REPLACE FUNCTION public.notify_phone_of_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE _person uuid;
BEGIN
  IF NEW.target_user_id IS NULL THEN
    RETURN NULL;
  END IF;
  -- Some older notices name the staff record instead of the account.
  SELECT COALESCE((SELECT e.auth_user_id FROM public.employees e WHERE e.id = NEW.target_user_id LIMIT 1), NEW.target_user_id) INTO _person;
  PERFORM public.ring_doorbell(ARRAY[_person], 'notifications_changed');
  PERFORM net.http_post(
    url := 'https://great-pearl-traceability-system.lovable.app/api/public/notice-push',
    headers := private_edge.header() || jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('id', NEW.id),
    timeout_milliseconds := 15000
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $function$;

REVOKE ALL ON FUNCTION public.notify_phone_of_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_phone_of_notification ON public.notifications;
CREATE TRIGGER notify_phone_of_notification
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.notify_phone_of_notification();