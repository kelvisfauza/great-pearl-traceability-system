CREATE OR REPLACE FUNCTION public.treasury_apply_cash_payout_source(p_entry_id uuid, p_source text, p_by text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_p public.treasury_pool_entries%ROWTYPE; v_by text; v_new numeric;
BEGIN
  IF p_source NOT IN ('bank','office') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Choose bank money or office cash');
  END IF;
  SELECT * INTO v_p FROM public.treasury_pool_entries WHERE id = p_entry_id FOR UPDATE;
  IF NOT FOUND OR v_p.channel <> 'cash' OR v_p.direction <> 'debit' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That cash payout was not found');
  END IF;
  IF COALESCE(v_p.metadata,'{}'::jsonb) ? 'cash_source'
     OR EXISTS (SELECT 1 FROM public.treasury_account_entries e WHERE e.account_code = 'cash_at_bank' AND e.reference = 'CASHPAY-' || v_p.id::text) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'The cash source for this payout is already recorded');
  END IF;
  v_by := COALESCE(NULLIF(btrim(p_by), ''), 'system');
  IF p_source = 'bank' THEN
    BEGIN
      v_new := public.treasury_account_post('cash_at_bank','debit',v_p.amount,'external','CASHPAY-' || v_p.id::text,NULL,
        v_p.related_user_email, v_p.related_user_name,
        'Cash drawn from bank for cash payout: ' || COALESCE(v_p.description,''), v_by,
        jsonb_build_object('manual', true, 'source', 'cash_payout', 'pool_entry_id', v_p.id, 'payout_reference', v_p.reference));
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
    END;
  END IF;
  UPDATE public.treasury_pool_entries
     SET metadata = COALESCE(metadata,'{}'::jsonb) || jsonb_build_object(
       'cash_source', CASE WHEN p_source = 'bank' THEN 'cash_at_bank' ELSE 'separate_office_cash' END,
       'cash_confirmed_by', v_by, 'cash_confirmation_at', now())
   WHERE id = v_p.id;
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, reason, record_data)
  VALUES ('confirm_cash_payment_channel', 'treasury_pool_entries', v_p.id::text, v_by,
    CASE WHEN p_source = 'bank' THEN 'Cash payout came from bank money; Cash at Bank reduced' ELSE 'Cash payout came from separate office cash; balances unchanged' END,
    jsonb_build_object('amount', v_p.amount, 'reference', v_p.reference, 'cash_source', p_source));
  RETURN jsonb_build_object('ok', true, 'bank_balance', v_new);
END; $function$;

REVOKE ALL ON FUNCTION public.treasury_apply_cash_payout_source(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.treasury_apply_cash_payout_source(uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.treasury_set_cash_payout_source(p_entry_id uuid, p_source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.treasury_is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the Super Admin can record where cash came from');
  END IF;
  RETURN public.treasury_apply_cash_payout_source(p_entry_id, p_source, COALESCE(public.current_user_email(), 'super_admin'));
END; $function$;

-- Called by the payment service at the moment Finance pays in cash.
CREATE OR REPLACE FUNCTION public.treasury_cash_source_at_payout(p_reference text, p_source text, p_by text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.treasury_pool_entries
   WHERE channel = 'cash' AND direction = 'debit' AND reference = p_reference
   ORDER BY created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_cash_entry');
  END IF;
  RETURN public.treasury_apply_cash_payout_source(v_id, p_source, p_by);
END; $function$;

REVOKE ALL ON FUNCTION public.treasury_cash_source_at_payout(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.treasury_cash_source_at_payout(text, text, text) TO service_role;

-- The seasonal greeting words shown on the sign-in page, before anyone is signed in. Greeting words only.
CREATE OR REPLACE FUNCTION public.seasonal_greeting()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT setting_value FROM public.system_settings WHERE setting_key = 'seasonal_greeting'
$function$;

REVOKE ALL ON FUNCTION public.seasonal_greeting() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seasonal_greeting() TO anon, authenticated, service_role;

INSERT INTO public.system_settings (setting_key, setting_value)
VALUES ('seasonal_greeting', jsonb_build_object('look', 'new_year', 'headline', 'Happy New Year', 'message', 'Wishing you a prosperous 2027', 'starts', '2027-01-01', 'ends', '2027-01-31', 'celebrate', true))
ON CONFLICT (setting_key) DO NOTHING;