CREATE SCHEMA IF NOT EXISTS trade_private;
REVOKE ALL ON SCHEMA trade_private FROM public, anon;
GRANT USAGE ON SCHEMA trade_private TO authenticated, service_role;

ALTER FUNCTION public.trade_can_allocate() SET SCHEMA trade_private;
ALTER FUNCTION public.trade_can_view() SET SCHEMA trade_private;
ALTER FUNCTION public.trade_contract_limits(uuid) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_allocation_queue() SET SCHEMA trade_private;
ALTER FUNCTION public.trade_allocate(text,text,uuid,uuid,numeric,text) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_reverse_allocation(uuid,text) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_request_extension(uuid,numeric,date,text,text) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_decide_extension(uuid,boolean) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_raise_exception(text,uuid,uuid,uuid,text,text,date) SET SCHEMA trade_private;
ALTER FUNCTION public.trade_resolve_exception(uuid,text) SET SCHEMA trade_private;
ALTER FUNCTION public._trade_actor() SET SCHEMA trade_private;

-- functions keep search_path=public; qualify internal calls
CREATE OR REPLACE FUNCTION trade_private.trade_can_view() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT trade_private.trade_can_allocate() OR public.user_has_permission('Sales') OR public.user_has_permission('Sales Marketing') OR public.user_has_permission('Finance')
$$;
ALTER FUNCTION trade_private.trade_allocation_queue() SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_allocate(text,text,uuid,uuid,numeric,text) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_reverse_allocation(uuid,text) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_request_extension(uuid,numeric,date,text,text) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_decide_extension(uuid,boolean) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_raise_exception(text,uuid,uuid,uuid,text,text,date) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_resolve_exception(uuid,text) SET search_path = public, trade_private;
ALTER FUNCTION trade_private.trade_contract_limits(uuid) SET search_path = public, trade_private;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA trade_private TO authenticated, service_role;

DROP POLICY "Trade staff view allocations" ON public.trade_allocation_entries;
DROP POLICY "Trade staff view extensions" ON public.contract_extensions;
DROP POLICY "Trade staff view exceptions" ON public.trade_exceptions;
CREATE POLICY "Trade staff view allocations" ON public.trade_allocation_entries FOR SELECT TO authenticated USING (trade_private.trade_can_view());
CREATE POLICY "Trade staff view extensions" ON public.contract_extensions FOR SELECT TO authenticated USING (trade_private.trade_can_view());
CREATE POLICY "Trade staff view exceptions" ON public.trade_exceptions FOR SELECT TO authenticated USING (trade_private.trade_can_view());

CREATE FUNCTION public.trade_allocation_queue()
RETURNS TABLE(item_kind text, item_id uuid, ref text, business_date date, quality text, buyer text, kg numeric, allocated_kg numeric, remaining_kg numeric, bucket text)
LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT * FROM trade_private.trade_allocation_queue() $$;
CREATE FUNCTION public.trade_allocate(p_request_key text, p_kind text, p_item_id uuid, p_contract_id uuid, p_kg numeric, p_spot_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_allocate(p_request_key,p_kind,p_item_id,p_contract_id,p_kg,p_spot_reason) $$;
CREATE FUNCTION public.trade_reverse_allocation(p_id uuid, p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_reverse_allocation(p_id,p_reason) $$;
CREATE FUNCTION public.trade_request_extension(p_contract uuid, p_extra_kg numeric, p_new_end date, p_doc text, p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_request_extension(p_contract,p_extra_kg,p_new_end,p_doc,p_reason) $$;
CREATE FUNCTION public.trade_decide_extension(p_id uuid, p_approve boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_decide_extension(p_id,p_approve) $$;
CREATE FUNCTION public.trade_raise_exception(p_kind text, p_contract uuid, p_clearance uuid, p_sale uuid, p_details text, p_owner text, p_due date)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_raise_exception(p_kind,p_contract,p_clearance,p_sale,p_details,p_owner,p_due) $$;
CREATE FUNCTION public.trade_resolve_exception(p_id uuid, p_resolution text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT trade_private.trade_resolve_exception(p_id,p_resolution) $$;
CREATE FUNCTION public.trade_contract_limits(p_contract uuid, OUT contracted numeric, OUT period_end date)
LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT * FROM trade_private.trade_contract_limits(p_contract) $$;

REVOKE EXECUTE ON FUNCTION public.trade_allocation_queue(), public.trade_allocate(text,text,uuid,uuid,numeric,text), public.trade_reverse_allocation(uuid,text), public.trade_request_extension(uuid,numeric,date,text,text), public.trade_decide_extension(uuid,boolean), public.trade_raise_exception(text,uuid,uuid,uuid,text,text,date), public.trade_resolve_exception(uuid,text), public.trade_contract_limits(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.trade_allocation_queue(), public.trade_allocate(text,text,uuid,uuid,numeric,text), public.trade_reverse_allocation(uuid,text), public.trade_request_extension(uuid,numeric,date,text,text), public.trade_decide_extension(uuid,boolean), public.trade_raise_exception(text,uuid,uuid,uuid,text,text,date), public.trade_resolve_exception(uuid,text), public.trade_contract_limits(uuid) TO authenticated, service_role;