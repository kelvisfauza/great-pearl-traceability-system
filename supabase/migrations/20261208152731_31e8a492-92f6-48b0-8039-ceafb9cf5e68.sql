CREATE SCHEMA IF NOT EXISTS christmas_gifts_private;
REVOKE ALL ON SCHEMA christmas_gifts_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA christmas_gifts_private TO authenticated,service_role;
ALTER FUNCTION public.christmas_gift_action(text,uuid,numeric,text,uuid) SET SCHEMA christmas_gifts_private;
REVOKE ALL ON FUNCTION christmas_gifts_private.christmas_gift_action(text,uuid,numeric,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION christmas_gifts_private.christmas_gift_action(text,uuid,numeric,text,uuid) TO authenticated,service_role;
CREATE FUNCTION public.christmas_gift_action(p_action text,p_employee_id uuid DEFAULT NULL,p_score numeric DEFAULT NULL,p_evidence text DEFAULT NULL,p_award_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT christmas_gifts_private.christmas_gift_action(p_action,p_employee_id,p_score,p_evidence,p_award_id) $$;
REVOKE ALL ON FUNCTION public.christmas_gift_action(text,uuid,numeric,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.christmas_gift_action(text,uuid,numeric,text,uuid) TO authenticated,service_role;