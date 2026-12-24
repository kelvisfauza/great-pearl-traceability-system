CREATE OR REPLACE FUNCTION public.notify_quality_staff(_heads_only boolean, _title text, _message text, _priority text DEFAULT 'normal')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.notifications (title, message, type, priority, target_user_id, target_department, is_read)
  SELECT _title, _message, 'quality', _priority, e.auth_user_id, e.department, false
  FROM public.employees e
  WHERE e.auth_user_id IS NOT NULL
    AND lower(COALESCE(e.status, 'active')) = 'active'
    AND COALESCE(e.disabled, false) = false
    AND e.department ILIKE '%quality%'
    AND (
      NOT _heads_only
      OR lower(COALESCE(e.role, '')) = 'quality manager'
      OR lower(COALESCE(e.position, '')) LIKE '%quality manager%'
      OR lower(COALESCE(e.position, '')) LIKE '%head of quality%'
    );
END $function$;

REVOKE ALL ON FUNCTION public.notify_quality_staff(boolean, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.quality_alert_new_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.notify_quality_staff(
    false,
    'New delivery to assess',
    concat_ws(' · ',
      NULLIF(btrim(COALESCE(NEW.supplier_name, '')), ''),
      CASE WHEN NEW.kilograms IS NOT NULL THEN rtrim(to_char(NEW.kilograms, 'FM999,999,990.##'), '.') || ' kg' END,
      NULLIF(btrim(COALESCE(NEW.coffee_type, '')), ''),
      CASE WHEN NULLIF(btrim(COALESCE(NEW.batch_number, '')), '') IS NOT NULL THEN 'Batch ' || btrim(NEW.batch_number) END
    ) || '. Waiting for assessment.',
    'normal');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.quality_alert_sampling_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.notify_quality_staff(
    false,
    'New sampling order' || COALESCE(' ' || NULLIF(btrim(COALESCE(NEW.order_number, '')), ''), ''),
    concat_ws(' · ',
      NULLIF(btrim(COALESCE(NEW.supplier_name, '')), ''),
      NULLIF(btrim(COALESCE(NEW.sample_type, '')), '')
    ) || '. Collect the sample from Store.',
    'normal');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.quality_alert_assessment_waiting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.notify_quality_staff(
    true,
    'Assessment awaiting approval',
    'Batch ' || COALESCE(NULLIF(btrim(COALESCE(NEW.batch_number, '')), ''), 'without a number')
      || COALESCE(' assessed by ' || NULLIF(btrim(COALESCE(NEW.assessed_by, '')), ''), '')
      || ' is waiting for your approval.',
    'high');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $function$;

REVOKE ALL ON FUNCTION public.quality_alert_new_delivery() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quality_alert_sampling_order() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quality_alert_assessment_waiting() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS quality_alert_new_delivery ON public.coffee_records;
CREATE TRIGGER quality_alert_new_delivery
AFTER INSERT ON public.coffee_records
FOR EACH ROW WHEN (NEW.status = 'pending')
EXECUTE FUNCTION public.quality_alert_new_delivery();

DROP TRIGGER IF EXISTS quality_alert_sampling_order ON public.quality_sampling_orders;
CREATE TRIGGER quality_alert_sampling_order
AFTER INSERT ON public.quality_sampling_orders
FOR EACH ROW WHEN (NEW.status IS NULL OR NEW.status = 'pending')
EXECUTE FUNCTION public.quality_alert_sampling_order();

DROP TRIGGER IF EXISTS quality_alert_assessment_waiting_insert ON public.quality_assessments;
CREATE TRIGGER quality_alert_assessment_waiting_insert
AFTER INSERT ON public.quality_assessments
FOR EACH ROW WHEN (NEW.status = 'pending_quality_manager')
EXECUTE FUNCTION public.quality_alert_assessment_waiting();

DROP TRIGGER IF EXISTS quality_alert_assessment_waiting_update ON public.quality_assessments;
CREATE TRIGGER quality_alert_assessment_waiting_update
AFTER UPDATE OF status ON public.quality_assessments
FOR EACH ROW WHEN (NEW.status = 'pending_quality_manager' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.quality_alert_assessment_waiting();