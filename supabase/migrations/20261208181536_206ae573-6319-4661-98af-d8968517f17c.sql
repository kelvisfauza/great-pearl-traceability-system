CREATE SCHEMA IF NOT EXISTS grn_settlement_private;
REVOKE ALL ON SCHEMA grn_settlement_private FROM public, anon;
GRANT USAGE ON SCHEMA grn_settlement_private TO authenticated, service_role;
ALTER FUNCTION public.post_grn_cash_settlement(uuid,numeric,text,date,text,text,text) SET SCHEMA grn_settlement_private;
ALTER FUNCTION grn_settlement_private.post_grn_cash_settlement(uuid,numeric,text,date,text,text,text) SET search_path = public;
CREATE OR REPLACE FUNCTION public.post_grn_cash_settlement(
  p_lot_id uuid, p_expected_amount numeric, p_method text, p_settlement_date date,
  p_voucher_ref text, p_idempotency_key text, p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  SELECT grn_settlement_private.post_grn_cash_settlement(p_lot_id,p_expected_amount,p_method,p_settlement_date,p_voucher_ref,p_idempotency_key,p_notes);
$$;
REVOKE ALL ON FUNCTION public.post_grn_cash_settlement(uuid,numeric,text,date,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.post_grn_cash_settlement(uuid,numeric,text,date,text,text,text) TO authenticated, service_role;