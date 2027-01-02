CREATE OR REPLACE FUNCTION public.treasury_difference_breakdown()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_cash jsonb; v_fund jsonb;
BEGIN
  IF NOT (public.treasury_is_super_admin() OR public.is_current_user_admin()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only administrators can view this');
  END IF;
  SELECT COALESCE(jsonb_agg(x ORDER BY x.created_at DESC), '[]'::jsonb) INTO v_cash FROM (
    SELECT p.id, p.created_at, p.amount, p.reference, p.related_user_name, p.description
    FROM public.treasury_pool_entries p
    WHERE p.channel = 'cash' AND p.direction = 'debit'
      AND p.category NOT IN ('transfer','adjustment','reconciliation')
      AND p.created_at > now() - interval '120 days'
      AND NOT (COALESCE(p.metadata,'{}'::jsonb) ? 'cash_source')
      AND NOT EXISTS (SELECT 1 FROM public.treasury_account_entries e WHERE e.account_code = 'cash_at_bank' AND e.reference = 'CASHPAY-' || p.id::text)
  ) x;
  SELECT COALESCE(jsonb_agg(y ORDER BY y.created_at DESC), '[]'::jsonb) INTO v_fund FROM (
    SELECT e.reference, e.created_at, e.account_code, a.name AS account_name, e.amount,
           COALESCE(e.metadata->>'channel','') AS channel, e.performed_by, e.description
    FROM public.treasury_account_entries e
    JOIN public.treasury_accounts a ON a.code = e.account_code
    WHERE e.reference LIKE 'FUND-%' AND e.direction = 'credit' AND e.counter_account = 'external'
      AND COALESCE((e.metadata->>'manual')::boolean, false)
      AND e.created_at > now() - interval '120 days'
      AND NOT EXISTS (SELECT 1 FROM public.treasury_account_entries c WHERE c.reference = 'CORR-' || e.reference)
  ) y;
  RETURN jsonb_build_object('ok', true, 'cash_payouts', v_cash, 'fundings', v_fund, 'can_fix', public.treasury_is_super_admin());
END; $function$;

CREATE OR REPLACE FUNCTION public.treasury_set_cash_payout_source(p_entry_id uuid, p_source text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_p public.treasury_pool_entries%ROWTYPE; v_by text; v_new numeric;
BEGIN
  IF NOT public.treasury_is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the Super Admin can record where cash came from');
  END IF;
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
  v_by := COALESCE(public.current_user_email(), 'super_admin');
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

CREATE OR REPLACE FUNCTION public.treasury_undo_funding(p_reference text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_e public.treasury_account_entries%ROWTYPE; v_by text; v_from text; v_new numeric; v_channel text; v_corr text;
BEGIN
  IF NOT public.treasury_is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the Super Admin can undo a funding entry');
  END IF;
  IF p_reference IS NULL OR p_reference NOT LIKE 'FUND-%' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That is not a funding entry');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('treasury_undo_funding:' || p_reference));
  SELECT * INTO v_e FROM public.treasury_account_entries
   WHERE reference = p_reference AND direction = 'credit' AND counter_account = 'external'
     AND COALESCE((metadata->>'manual')::boolean, false)
   ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'That funding entry was not found'); END IF;
  v_corr := 'CORR-' || p_reference;
  IF EXISTS (SELECT 1 FROM public.treasury_account_entries WHERE reference = v_corr) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That funding entry was already undone');
  END IF;
  -- Funding into Loans & Overdrafts is swept into Invest & Earn in the same step, so take it back from there.
  v_from := CASE WHEN EXISTS (SELECT 1 FROM public.treasury_account_entries s WHERE s.reference = p_reference
                 AND s.account_code = 'invest_earn' AND s.direction = 'credit' AND COALESCE((s.metadata->>'lending_pool')::boolean,false))
            THEN 'invest_earn' ELSE v_e.account_code END;
  v_by := COALESCE(public.current_user_email(), 'super_admin');
  v_channel := COALESCE(v_e.metadata->>'channel', 'yo_payments');
  BEGIN
    v_new := public.treasury_account_post(v_from,'debit',v_e.amount,'external',v_corr,NULL,NULL,NULL,
      'Correction: funding ' || p_reference || ' was not new money', v_by,
      jsonb_build_object('manual', true, 'correction_of', p_reference));
  EXCEPTION WHEN others THEN
    RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
  END;
  PERFORM public.record_treasury_entry('debit'::public.treasury_direction, v_e.amount,
    CASE WHEN v_channel IN ('cash','bank') THEN v_channel::public.treasury_channel ELSE 'yo_payments'::public.treasury_channel END,
    'adjustment'::public.treasury_category, v_corr, NULL, NULL,
    'Correction: funding ' || p_reference || ' was not new money', v_by,
    jsonb_build_object('correction_of', p_reference, 'treasury_account', v_from));
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, reason, record_data)
  VALUES ('undo_treasury_funding', 'treasury_account_entries', v_e.id::text, v_by, 'Funding entry was not new money',
    jsonb_build_object('reference', p_reference, 'amount', v_e.amount, 'taken_from', v_from));
  RETURN jsonb_build_object('ok', true, 'reference', v_corr, 'taken_from', v_from, 'balance', v_new);
END; $function$;

REVOKE ALL ON FUNCTION public.treasury_difference_breakdown() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.treasury_set_cash_payout_source(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.treasury_undo_funding(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.treasury_difference_breakdown() TO authenticated;
GRANT EXECUTE ON FUNCTION public.treasury_set_cash_payout_source(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.treasury_undo_funding(text) TO authenticated;