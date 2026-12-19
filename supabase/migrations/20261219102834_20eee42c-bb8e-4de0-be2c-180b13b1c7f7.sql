-- Loan and salary-advance repayments that dip into overdraft carry the standard 2.75% access fee
-- (they charged 0.5%, worked out in the browser for loans). The shortfall and the fee are now worked
-- out here from the balance staff see, and overdraft is used only when the person has it switched on,
-- not frozen, and with room for the shortfall plus its fee.

-- What a wallet repayment of p_amount would take from overdraft, and whether overdraft can carry it.
CREATE OR REPLACE FUNCTION public.overdraft_repayment_position(p_user_id text, p_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_wallet numeric;
  v_part numeric;
  v_fee numeric;
  v_room numeric;
  v_acc public.overdraft_accounts;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'error', 'Enter the amount to pay.');
  END IF;
  v_wallet := COALESCE(public.get_effective_wallet_balance(p_user_id), 0);
  v_part := LEAST(p_amount, GREATEST(0, p_amount - GREATEST(v_wallet, 0)));
  IF v_part <= 0 THEN
    RETURN jsonb_build_object('ok', true, 'wallet', v_wallet, 'overdraft_portion', 0, 'overdraft_fee', 0);
  END IF;
  v_fee := round(v_part * 0.0275);

  SELECT * INTO v_acc FROM public.overdraft_accounts
   WHERE user_id::text = p_user_id AND status = 'active'
   ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'no_overdraft', 'wallet', v_wallet, 'overdraft_portion', v_part, 'overdraft_fee', v_fee,
      'error', 'Your wallet has UGX ' || to_char(GREATEST(floor(v_wallet), 0), 'FM999,999,999,990') || ' and you do not have an overdraft, so this payment cannot be taken. Pay a smaller amount or add money to your wallet first.');
  END IF;
  IF v_acc.frozen THEN
    RETURN jsonb_build_object('ok', false, 'code', 'overdraft_frozen', 'wallet', v_wallet, 'overdraft_portion', v_part, 'overdraft_fee', v_fee,
      'error', 'Your wallet does not cover this payment and your overdraft is frozen. Pay a smaller amount or add money to your wallet first.');
  END IF;
  v_room := GREATEST(0, v_acc.approved_limit - GREATEST(COALESCE(v_acc.outstanding_balance, 0), GREATEST(0, -v_wallet)));
  IF v_part + v_fee > v_room THEN
    RETURN jsonb_build_object('ok', false, 'code', 'overdraft_room', 'wallet', v_wallet, 'overdraft_portion', v_part, 'overdraft_fee', v_fee,
      'overdraft_available', floor(v_room / 1.0275),
      'error', 'Your overdraft cannot cover the UGX ' || to_char(v_part, 'FM999,999,999,990') || ' shortfall and its 2.75% fee. It has room for UGX '
        || to_char(floor(v_room / 1.0275), 'FM999,999,999,990') || '.');
  END IF;
  RETURN jsonb_build_object('ok', true, 'wallet', v_wallet, 'overdraft_portion', v_part, 'overdraft_fee', v_fee, 'overdraft_account_id', v_acc.id);
END;
$function$;

-- Posts the 2.75% access fee for a repayment already debited under p_parent_reference, and records the
-- overdraft use. Safe to call twice: the fee reference is the repayment reference plus -ODFEE.
CREATE OR REPLACE FUNCTION public.overdraft_post_repayment_fee(p_user_id text, p_parent_reference text, p_portion numeric, p_context jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ref text := p_parent_reference || '-ODFEE';
  v_parent_id uuid;
  v_parent_amount numeric;
  v_part numeric;
  v_fee numeric;
  v_fee_id uuid;
  v_wallet numeric;
  v_out numeric;
  v_purpose text := COALESCE(NULLIF(p_context->>'purpose', ''), 'a repayment');
  v_acc public.overdraft_accounts;
BEGIN
  IF p_portion IS NULL OR p_portion <= 0 THEN
    RETURN jsonb_build_object('ok', true, 'overdraft_portion', 0, 'overdraft_fee', 0);
  END IF;
  SELECT id, -amount INTO v_parent_id, v_parent_amount FROM public.ledger_entries
   WHERE reference = p_parent_reference AND user_id = p_user_id AND amount < 0;
  IF v_parent_id IS NULL THEN RAISE EXCEPTION 'The repayment % was not found for this wallet', p_parent_reference; END IF;
  v_part := LEAST(p_portion, v_parent_amount);

  SELECT -amount INTO v_fee FROM public.ledger_entries WHERE reference = v_ref;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'overdraft_portion', v_part, 'overdraft_fee', v_fee);
  END IF;

  SELECT * INTO v_acc FROM public.overdraft_accounts
   WHERE user_id::text = p_user_id AND status = 'active'
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No active overdraft for this wallet'; END IF;

  v_fee := round(v_part * 0.0275);
  IF v_fee > 0 THEN
    INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
    VALUES (
      p_user_id, 'WITHDRAWAL', -v_fee, v_ref, 'OVERDRAFT_FEE',
      (COALESCE(p_context, '{}'::jsonb) - 'purpose') || jsonb_build_object(
        'type', 'overdraft_fee',
        'overdraft_account_id', v_acc.id,
        'fee_rate', 0.0275,
        'draw_amount', v_part,
        'parent_reference', p_parent_reference,
        'parent_ledger_id', v_parent_id,
        'description', 'Overdraft 2.75% access fee on UGX ' || to_char(v_part, 'FM999,999,999,990') || ' drawn for ' || v_purpose
      )
    ) RETURNING id INTO v_fee_id;
  END IF;

  v_wallet := COALESCE(public.get_effective_wallet_balance(p_user_id), 0);
  v_out := GREATEST(0, -v_wallet);

  UPDATE public.overdraft_accounts
     SET outstanding_balance = v_out,
         total_drawn = COALESCE(total_drawn, 0) + v_part,
         last_used_at = now(),
         updated_at = now()
   WHERE id = v_acc.id;

  INSERT INTO public.overdraft_transactions (account_id, user_id, transaction_type, amount, balance_after, ledger_entry_id, reference, metadata)
  VALUES (v_acc.id, v_acc.user_id, 'draw', v_part, v_out, v_parent_id, 'OD-REPAY-' || v_parent_id::text,
          jsonb_build_object('mode', 'negative_wallet', 'reason', initcap(v_purpose), 'parent_reference', p_parent_reference, 'fee_amount', v_fee, 'fee_rate', 0.0275));
  IF v_fee > 0 THEN
    INSERT INTO public.overdraft_transactions (account_id, user_id, transaction_type, amount, balance_after, ledger_entry_id, reference, metadata)
    VALUES (v_acc.id, v_acc.user_id, 'fee', v_fee, v_out, v_fee_id, 'OD-REPAY-FEE-' || v_parent_id::text,
            jsonb_build_object('draw_amount', v_part, 'fee_rate', 0.0275, 'parent_reference', p_parent_reference));
  END IF;

  RETURN jsonb_build_object('ok', true, 'already', false, 'overdraft_portion', v_part, 'overdraft_fee', v_fee);
END;
$function$;

REVOKE ALL ON FUNCTION public.overdraft_repayment_position(text, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.overdraft_post_repayment_fee(text, text, numeric, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.overdraft_repayment_position(text, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.overdraft_post_repayment_fee(text, text, numeric, jsonb) TO service_role;

-- Salary-advance repayment from the wallet: same steps as before, with the shortfall and its fee taken
-- from the shared rules above, one repayment at a time per person, and the advance row held while it changes.
CREATE OR REPLACE FUNCTION public.repay_salary_advance_from_wallet(p_advance_id uuid, p_amount numeric, p_use_overdraft boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_caller_email text;
  v_adv record;
  v_user_id text;
  v_pos jsonb;
  v_od_portion numeric := 0;
  v_od_fee numeric := 0;
  v_ref text;
  v_new_remaining numeric;
  v_is_cleared boolean;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_amount IS NULL OR p_amount < 500 THEN
    RAISE EXCEPTION 'Minimum amount is UGX 500';
  END IF;

  SELECT email INTO v_caller_email FROM auth.users WHERE id = v_caller;

  SELECT * INTO v_adv FROM public.employee_salary_advances WHERE id = p_advance_id FOR UPDATE;
  IF v_adv IS NULL THEN RAISE EXCEPTION 'Advance not found'; END IF;
  IF lower(v_adv.employee_email) <> lower(v_caller_email) THEN
    RAISE EXCEPTION 'Not authorised for this advance';
  END IF;
  IF p_amount > COALESCE(v_adv.remaining_balance, 0) THEN
    RAISE EXCEPTION 'Amount exceeds outstanding balance';
  END IF;

  v_user_id := COALESCE(public.get_unified_user_id(v_adv.employee_email), v_caller::text);
  -- One wallet repayment at a time per person (shared with loan repayment from the wallet).
  PERFORM pg_advisory_xact_lock(hashtextextended('loan-wallet-repay:' || v_user_id, 0));

  v_pos := public.overdraft_repayment_position(v_user_id, p_amount);
  v_od_portion := COALESCE((v_pos->>'overdraft_portion')::numeric, 0);
  v_od_fee := COALESCE((v_pos->>'overdraft_fee')::numeric, 0);
  IF v_od_portion > 0 AND NOT COALESCE(p_use_overdraft, false) THEN
    RAISE EXCEPTION 'Overdraft required but not authorised';
  END IF;
  IF (v_pos->>'ok')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION '%', COALESCE(v_pos->>'error', 'This payment cannot be taken from your wallet');
  END IF;

  v_ref := 'ADVREPAY-WALLET-' || substring(p_advance_id::text, 1, 8) || '-' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint::text;

  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (
    v_user_id, 'WITHDRAWAL', -p_amount, v_ref, 'SALARY_ADVANCE_REPAYMENT',
    jsonb_build_object(
      'advance_id', p_advance_id,
      'source', 'wallet_advance_repayment',
      'type', 'internal_transfer_credit',
      'bypass_treasury_check', true,
      'description', 'Salary advance repayment from wallet – UGX ' || p_amount::text ||
        CASE WHEN v_od_portion > 0 THEN ' (incl. OD top-up UGX ' || v_od_portion::text || ')' ELSE '' END,
      'overdraft_portion', CASE WHEN v_od_portion > 0 THEN v_od_portion ELSE NULL END,
      'uses_overdraft', v_od_portion > 0
    )
  );

  IF v_od_portion > 0 THEN
    v_od_fee := COALESCE((public.overdraft_post_repayment_fee(v_user_id, v_ref, v_od_portion,
      jsonb_build_object('advance_id', p_advance_id, 'purpose', 'a salary advance repayment'))->>'overdraft_fee')::numeric, 0);
  END IF;

  v_new_remaining := GREATEST(0, COALESCE(v_adv.remaining_balance, 0) - p_amount);
  v_is_cleared := v_new_remaining <= 0;

  -- Keep this trusted flag active through both the advance update and payment-log insert.
  -- The payment-log trigger must not deduct the same repayment a second time.
  PERFORM set_config('app.trusted_advance_repay', p_advance_id::text, true);

  UPDATE public.employee_salary_advances
     SET remaining_balance = v_new_remaining,
         status = CASE WHEN v_is_cleared THEN 'cleared' ELSE 'active' END,
         updated_at = now()
   WHERE id = p_advance_id;

  INSERT INTO public.salary_advance_payments (advance_id, employee_email, amount_paid, status, approved_by)
  VALUES (p_advance_id, v_adv.employee_email, p_amount, 'approved', v_caller_email);

  PERFORM set_config('app.trusted_advance_repay', '', true);

  RETURN jsonb_build_object(
    'ok', true,
    'reference', v_ref,
    'amount', p_amount,
    'overdraft_portion', v_od_portion,
    'overdraft_fee', v_od_fee,
    'new_remaining', v_new_remaining,
    'cleared', v_is_cleared
  );
END;
$function$;