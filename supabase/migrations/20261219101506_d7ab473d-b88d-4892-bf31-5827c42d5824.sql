-- Loan repayment from the borrower's own wallet, worked out and checked inside the database.
-- The amount needed to close a loan is calculated here, never taken from the caller, and the wallet
-- debit, the loan update and the installment updates happen in one step or not at all.

-- What closes a loan today: principal still owed, plus daily interest for the days the money was held,
-- plus penalties already charged, and never more than the scheduled balance.
CREATE OR REPLACE FUNCTION public.loan_early_payoff(p_loan public.loans, p_today date DEFAULT NULL)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_today date := COALESCE(p_today, (now() AT TIME ZONE 'Africa/Kampala')::date);
  v_remaining numeric := ceil(GREATEST(0, COALESCE(p_loan.remaining_balance, 0)));
  v_rate numeric;
  v_days integer;
  v_interest numeric;
  v_early numeric;
BEGIN
  IF p_loan.start_date IS NULL OR COALESCE(p_loan.loan_amount, 0) <= 0 THEN
    RETURN v_remaining;
  END IF;
  v_rate := CASE COALESCE(p_loan.loan_type, 'quick')
    WHEN 'quick' THEN 10 WHEN 'long_term' THEN 10 WHEN 'pure_salary' THEN 15 WHEN 'business' THEN 8
    ELSE COALESCE(p_loan.interest_rate, 15) END;
  v_days := GREATEST(1, v_today - p_loan.start_date);
  -- One division at the end, so whole-shilling results are never rounded up by a repeating decimal.
  v_interest := ceil(p_loan.loan_amount * v_rate * v_days / 3000);
  v_early := GREATEST(0, ceil(p_loan.loan_amount - COALESCE(p_loan.paid_amount, 0) + v_interest + COALESCE(p_loan.penalty_amount, 0)));
  RETURN LEAST(v_early, v_remaining);
END;
$function$;

-- For the repayment service, which runs without a signed-in user.
CREATE OR REPLACE FUNCTION public.loan_early_payoff_by_id(p_loan_id uuid)
RETURNS numeric
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_loan public.loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN public.loan_early_payoff(v_loan);
END;
$function$;

-- The borrower's own wallet money that can go to a loan: nothing promised to a waiting withdrawal,
-- nothing locked, and never overdraft.
CREATE OR REPLACE FUNCTION public.loan_repay_wallet_available(p_email text)
RETURNS numeric
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_user text; v_locked numeric;
BEGIN
  v_user := public.get_unified_user_id(p_email);
  IF v_user IS NULL OR v_user = '' THEN RETURN 0; END IF;
  SELECT GREATEST(0, COALESCE(wallet_locked_amount, 0)) INTO v_locked FROM public.employees WHERE email = p_email LIMIT 1;
  RETURN GREATEST(0, floor(
    COALESCE(public.get_effective_wallet_balance(v_user), 0)
    - COALESCE(public.get_pending_wallet_commitments(v_user, p_email), 0)
    - COALESCE(v_locked, 0)));
END;
$function$;

-- What the borrower sees before paying.
CREATE OR REPLACE FUNCTION public.loan_wallet_repayment_quote(p_loan_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_email text;
  v_loan public.loans%ROWTYPE;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_caller;
  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id;
  IF NOT FOUND OR lower(COALESCE(v_loan.employee_email, '')) <> lower(COALESCE(v_email, '-')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This loan could not be found.');
  END IF;
  IF v_loan.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_active', 'message', 'This loan is not open for repayment.');
  END IF;
  RETURN jsonb_build_object(
    'ok', true,
    'payoff', public.loan_early_payoff(v_loan),
    'remaining', ceil(GREATEST(0, COALESCE(v_loan.remaining_balance, 0))),
    'wallet_available', public.loan_repay_wallet_available(v_loan.employee_email));
END;
$function$;

-- Pays part or all of the caller's own loan from their own wallet money.
CREATE OR REPLACE FUNCTION public.repay_loan_from_wallet(p_loan_id uuid, p_amount numeric, p_reference text, p_seen_payoff numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_email text;
  v_loan public.loans%ROWTYPE;
  v_user text;
  v_prior record;
  v_payoff numeric;
  v_available numeric;
  v_close boolean;
  v_new_paid numeric;
  v_new_remaining numeric;
  v_left numeric;
  v_inst record;
  v_owed numeric;
  v_pay numeric;
  v_inst_paid numeric;
  v_is_paid boolean;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_caller;

  IF p_reference IS NULL OR p_reference !~ ('^LOANREPAY-WALLET-' || substring(p_loan_id::text, 1, 8) || '-[0-9]{13}-[0-9A-Za-z]{4,8}$') THEN
    RAISE EXCEPTION 'Invalid repayment reference';
  END IF;

  -- One repayment at a time per loan; everything below sees the loan as it is now.
  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND OR lower(COALESCE(v_loan.employee_email, '')) <> lower(COALESCE(v_email, '-')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This loan could not be found.');
  END IF;

  v_user := public.get_unified_user_id(v_loan.employee_email);
  IF v_user IS NULL OR v_user = '' THEN RAISE EXCEPTION 'Could not resolve borrower account'; END IF;

  -- A repeat of a payment already taken is answered from what was saved, never taken twice.
  SELECT user_id, amount, metadata INTO v_prior FROM public.ledger_entries WHERE reference = p_reference;
  IF FOUND THEN
    IF v_prior.user_id <> v_user OR v_prior.metadata->>'loan_id' IS DISTINCT FROM p_loan_id::text THEN
      RAISE EXCEPTION 'Invalid repayment reference';
    END IF;
    RETURN jsonb_build_object('ok', true, 'already', true, 'reference', p_reference, 'amount', abs(v_prior.amount),
      'new_paid_amount', COALESCE(v_loan.paid_amount, 0), 'new_remaining_balance', COALESCE(v_loan.remaining_balance, 0),
      'is_fully_paid', v_loan.status = 'completed');
  END IF;

  IF v_loan.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_active', 'message', 'This loan is not open for repayment.');
  END IF;

  v_payoff := public.loan_early_payoff(v_loan);
  IF v_payoff <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'nothing_owed', 'message', 'Nothing is owed on this loan.');
  END IF;
  IF p_seen_payoff IS DISTINCT FROM v_payoff THEN
    RETURN jsonb_build_object('ok', false, 'code', 'payoff_changed', 'payoff', v_payoff,
      'message', 'The amount owed on this loan has changed. Please check the new figure and try again.');
  END IF;
  IF p_amount IS NULL OR p_amount <> floor(p_amount) OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff, 'message', 'Enter the amount in whole shillings.');
  END IF;
  IF p_amount > v_payoff THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff,
      'message', 'The most that can be paid on this loan now is UGX ' || to_char(v_payoff, 'FM999,999,999,990') || '.');
  END IF;
  IF p_amount < 500 AND p_amount < v_payoff THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff, 'message', 'Minimum amount is UGX 500.');
  END IF;

  -- One wallet payment at a time per person, so two payments cannot both count the same money.
  PERFORM pg_advisory_xact_lock(hashtextextended('loan-wallet-repay:' || v_user, 0));
  v_available := public.loan_repay_wallet_available(v_loan.employee_email);
  IF p_amount > v_available THEN
    RETURN jsonb_build_object('ok', false, 'code', 'insufficient', 'payoff', v_payoff, 'wallet_available', v_available,
      'message', 'Your wallet has UGX ' || to_char(v_available, 'FM999,999,999,990') || ' available for this payment.');
  END IF;

  v_close := p_amount >= v_payoff;

  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_user, 'LOAN_REPAYMENT', -p_amount, p_reference, 'LOAN_REPAYMENT', jsonb_build_object(
    'description', 'Loan repayment via wallet (UGX ' || to_char(p_amount, 'FM999,999,999,990') || ')',
    'loan_id', p_loan_id,
    'method', 'wallet',
    'source', 'loan_repayment_out',
    'paid_before', COALESCE(v_loan.paid_amount, 0),
    'close_loan', v_close,
    'payoff_at_payment', v_payoff,
    'notes', NULL,
    'uses_overdraft', false,
    'overdraft_portion', 0,
    'bypass_treasury_check', true));

  v_new_paid := COALESCE(v_loan.paid_amount, 0) + p_amount;
  v_new_remaining := CASE WHEN v_close THEN 0 ELSE GREATEST(0, COALESCE(v_loan.remaining_balance, 0) - p_amount) END;
  v_close := v_close OR v_new_remaining <= 0;

  -- The borrower may not change loan figures directly; this routine has just checked them.
  PERFORM set_config('app.loan_counter_accept', p_loan_id::text, true);
  UPDATE public.loans
     SET paid_amount = v_new_paid,
         remaining_balance = v_new_remaining,
         status = CASE WHEN v_close THEN 'completed' ELSE 'active' END,
         is_defaulted = CASE WHEN v_close THEN false ELSE is_defaulted END,
         updated_at = now()
   WHERE id = p_loan_id;
  PERFORM set_config('app.loan_counter_accept', '', true);

  -- Installments, earliest first. Closing the loan closes every remaining installment.
  v_left := p_amount;
  FOR v_inst IN
    SELECT id FROM public.loan_repayments
     WHERE loan_id = p_loan_id AND status IN ('pending', 'overdue')
     ORDER BY due_date ASC, installment_number ASC
  LOOP
    EXIT WHEN v_left <= 0 AND NOT v_close;
    -- Read again: saving one installment can re-spread payments across the others.
    SELECT GREATEST(0, amount_due - COALESCE(amount_paid, 0)), COALESCE(amount_paid, 0), status NOT IN ('pending', 'overdue')
      INTO v_owed, v_inst_paid, v_is_paid FROM public.loan_repayments WHERE id = v_inst.id;
    CONTINUE WHEN v_is_paid;
    v_pay := CASE WHEN v_close THEN v_owed ELSE LEAST(v_left, v_owed) END;
    UPDATE public.loan_repayments
       SET amount_paid = v_inst_paid + v_pay,
           status = CASE WHEN v_close OR v_inst_paid + v_pay >= amount_due THEN 'paid' ELSE status END,
           paid_date = CASE WHEN v_close OR v_inst_paid + v_pay >= amount_due THEN (now() AT TIME ZONE 'Africa/Kampala')::date ELSE NULL END,
           payment_reference = p_reference,
           deducted_from = 'Wallet Repayment'
     WHERE id = v_inst.id;
    v_left := v_left - LEAST(v_left, v_pay);
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'already', false, 'reference', p_reference, 'amount', p_amount,
    'new_paid_amount', v_new_paid, 'new_remaining_balance', v_new_remaining, 'is_fully_paid', v_close);
END;
$function$;

REVOKE ALL ON FUNCTION public.loan_early_payoff(public.loans, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.loan_early_payoff_by_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.loan_repay_wallet_available(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.loan_wallet_repayment_quote(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.repay_loan_from_wallet(uuid, numeric, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.loan_early_payoff_by_id(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.loan_early_payoff(public.loans, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.loan_wallet_repayment_quote(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.repay_loan_from_wallet(uuid, numeric, text, numeric) TO authenticated, service_role;