-- Money a locked wallet has already taken out of its locked balance since the lock was set.
-- It uses up the same overdraft room, so a lock can never be emptied on top of a full overdraft.
CREATE OR REPLACE FUNCTION public.overdraft_used_against_lock(p_user_id text)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_locked numeric := 0;
  v_since timestamptz;
  v_used numeric := 0;
BEGIN
  SELECT COALESCE(wallet_locked_amount,0), wallet_locked_at INTO v_locked, v_since
  FROM public.employees WHERE auth_user_id::text=p_user_id OR email=p_user_id LIMIT 1;
  IF COALESCE(v_locked,0) <= 0 THEN RETURN 0; END IF;
  SELECT COALESCE(sum((le.metadata->>'overdraft_against_lock')::numeric),0) INTO v_used
  FROM public.ledger_entries le
  WHERE le.user_id=p_user_id AND le.metadata ? 'overdraft_against_lock'
    AND le.created_at >= COALESCE(v_since,'-infinity'::timestamptz);
  RETURN GREATEST(COALESCE(v_used,0),0);
END $fn$;
REVOKE ALL ON FUNCTION public.overdraft_used_against_lock(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.overdraft_used_against_lock(text) TO service_role;

-- The signed-in person's own figure, so the request screen offers exactly what the release allows.
CREATE OR REPLACE FUNCTION public.my_overdraft_used_against_lock()
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE v_user_id text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  v_user_id := COALESCE(public.get_unified_user_id(auth.jwt()->>'email'), auth.uid()::text);
  RETURN public.overdraft_used_against_lock(v_user_id);
END $fn$;
REVOKE ALL ON FUNCTION public.my_overdraft_used_against_lock() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_overdraft_used_against_lock() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.secure_wallet_withdrawal(p_user_id text, p_amount numeric, p_provider text, p_provider_reference text, p_ledger_reference text, p_actor text, p_description text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_fee numeric;
  v_balance numeric;
  v_available numeric;
  v_email text;
  v_existing public.ledger_entries%ROWTYPE;
  v_principal_id uuid;
  v_effective numeric;
  v_locked numeric := 0;
  v_overdraft numeric := 0;
  v_locked_balance numeric := 0;
  v_against_lock numeric := 0;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Invalid withdrawal amount'; END IF;
  IF nullif(p_user_id,'') IS NULL OR nullif(p_provider_reference,'') IS NULL OR nullif(p_ledger_reference,'') IS NULL THEN
    RAISE EXCEPTION 'Wallet owner and unique attempt references are required';
  END IF;
  IF p_provider NOT IN ('gosente','yo','cash','bank') THEN RAISE EXCEPTION 'Invalid withdrawal provider'; END IF;
  v_fee := public.withdrawal_service_charge(p_amount);
  PERFORM pg_advisory_xact_lock(hashtext('wallet_withdrawal:'||p_user_id));

  SELECT * INTO v_existing FROM public.ledger_entries WHERE reference=p_ledger_reference FOR UPDATE;
  IF FOUND THEN
    IF v_existing.user_id IS DISTINCT FROM p_user_id OR v_existing.amount IS DISTINCT FROM -p_amount
       OR v_existing.source_category IS DISTINCT FROM 'WITHDRAWAL'
       OR v_existing.metadata->>'payout_reference' IS DISTINCT FROM p_provider_reference THEN
      RAISE EXCEPTION 'Saved wallet debit does not match this payout attempt';
    END IF;
    IF v_fee > 0 AND NOT EXISTS (
      SELECT 1 FROM public.ledger_entries WHERE reference=p_ledger_reference||'-FEE' AND user_id=p_user_id AND amount=-v_fee
    ) THEN RAISE EXCEPTION 'Saved withdrawal service charge is missing'; END IF;
    RETURN jsonb_build_object('ok',true,'existing',true,'ledger_reference',p_ledger_reference,'service_fee',v_fee,'total_deducted',p_amount+v_fee);
  END IF;

  v_balance := public.get_spendable_wallet_balance(p_user_id);
  v_effective := COALESCE(public.get_effective_wallet_balance(p_user_id),0);
  SELECT email, COALESCE(wallet_locked_amount,0) INTO v_email, v_locked
  FROM public.employees WHERE auth_user_id::text=p_user_id OR email=p_user_id LIMIT 1;
  IF v_email IS NOT NULL THEN
    SELECT available_balance INTO v_available FROM public.get_user_balance_safe(v_email) LIMIT 1;
    IF v_available IS NOT NULL THEN v_balance := LEAST(v_balance,v_available); END IF;
  END IF;
  -- Approved overdraft room counts toward a release, also for a locked wallet (owner decision, 15 Dec 2026).
  -- What a locked wallet has already taken out of its locked balance uses up the same room,
  -- so the most a locked person can ever take is their unlocked money plus their overdraft room.
  SELECT floor(GREATEST(0, oa.approved_limit - oa.outstanding_balance) / 1.0275) INTO v_overdraft
  FROM public.overdraft_accounts oa
  WHERE oa.user_id::text = p_user_id AND oa.status = 'active' AND NOT COALESCE(oa.frozen,false)
  LIMIT 1;
  IF COALESCE(v_locked,0) > 0 THEN
    v_locked_balance := LEAST(v_locked, GREATEST(v_effective,0));
    v_overdraft := GREATEST(0, COALESCE(v_overdraft,0) - public.overdraft_used_against_lock(p_user_id));
  END IF;
  v_balance := GREATEST(COALESCE(v_balance,0),0) + COALESCE(v_overdraft,0);
  IF v_balance < p_amount+v_fee THEN
    IF v_locked_balance > 0 THEN
      RAISE EXCEPTION 'INSUFFICIENT_WALLET_FUNDS: UGX % of this wallet is locked, leaving UGX % available including overdraft, but this payout needs UGX % including the service charge. No provider request was sent.',
        to_char(v_locked,'FM999,999,999,990'),to_char(v_balance,'FM999,999,999,990'),to_char(p_amount+v_fee,'FM999,999,999,990');
    END IF;
    RAISE EXCEPTION 'INSUFFICIENT_WALLET_FUNDS: Wallet has UGX % available but this payout needs UGX % including the service charge. No provider request was sent.',
      to_char(v_balance,'FM999,999,999,990'),to_char(p_amount+v_fee,'FM999,999,999,990');
  END IF;
  -- Part of this payout that comes out of the locked balance (the rest below zero is ordinary overdraft).
  v_against_lock := GREATEST(0, v_locked_balance - GREATEST(v_effective - (p_amount+v_fee), 0));

  INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
  VALUES(
    p_user_id,'WITHDRAWAL',-p_amount,p_ledger_reference,'WITHDRAWAL',
    COALESCE(p_metadata,'{}'::jsonb) - 'bypass_treasury_accounts' - 'bypass_treasury_check' - 'overdraft_against_lock'
      || jsonb_build_object(
        'description',COALESCE(p_description,'Wallet withdrawal'),
        'provider',p_provider,
        'payout_reference',p_provider_reference,
        'released_by',p_actor,
        'wallet_secured_before_send',true
      )
      || CASE WHEN v_against_lock > 0 THEN jsonb_build_object('overdraft_against_lock',v_against_lock) ELSE '{}'::jsonb END
  ) RETURNING id INTO v_principal_id;

  IF v_principal_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ledger_entries WHERE id=v_principal_id AND user_id=p_user_id AND amount=-p_amount AND reference=p_ledger_reference
  ) THEN RAISE EXCEPTION 'Wallet principal was not secured'; END IF;
  IF v_fee > 0 AND NOT EXISTS (
    SELECT 1 FROM public.ledger_entries WHERE reference=p_ledger_reference||'-FEE' AND user_id=p_user_id AND amount=-v_fee
  ) THEN RAISE EXCEPTION 'Wallet service charge was not secured'; END IF;

  RETURN jsonb_build_object('ok',true,'existing',false,'ledger_id',v_principal_id,'ledger_reference',p_ledger_reference,'service_fee',v_fee,'total_deducted',p_amount+v_fee);
END $fn$;