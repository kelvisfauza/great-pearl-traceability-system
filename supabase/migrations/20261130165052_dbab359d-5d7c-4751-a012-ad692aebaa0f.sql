DO $migration$
DECLARE
  v_def text;
  v_count int;
BEGIN
  v_def := pg_get_functiondef('public.transfer_wallet_funds(text,text,numeric,text,text,text,text,text)'::regprocedure);
  v_count := (length(v_def) - length(replace(v_def, $$AND entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT')$$, ''))) / length($$AND entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT')$$);
  IF v_count <> 2 THEN RAISE EXCEPTION 'Unexpected transfer balance formula count: %', v_count; END IF;
  v_def := replace(v_def, $$  SELECT COALESCE(SUM(amount), 0)
    INTO v_sender_balance
  FROM public.ledger_entries
  WHERE user_id = p_sender_user_id
    AND entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');$$, $$  v_sender_balance := public.get_effective_wallet_balance(p_sender_user_id);$$);
  v_def := replace(v_def, $$  SELECT COALESCE(SUM(amount), 0)
    INTO v_receiver_balance
  FROM public.ledger_entries
  WHERE user_id = p_receiver_user_id
    AND entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');$$, $$  v_receiver_balance := public.get_effective_wallet_balance(p_receiver_user_id);$$);
  IF position('get_effective_wallet_balance(p_sender_user_id)' in v_def) = 0 OR position('get_effective_wallet_balance(p_receiver_user_id)' in v_def) = 0 THEN
    RAISE EXCEPTION 'Transfer balance replacement failed';
  END IF;
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.validate_withdrawal_balance(uuid,numeric)'::regprocedure);
  v_def := replace(v_def, $$  SELECT COALESCE(SUM(amount), 0) INTO v_balance
  FROM ledger_entries
  WHERE user_id = p_user_id::text
    AND entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');$$, $$  v_balance := public.get_effective_wallet_balance(p_user_id::text);$$);
  IF position('get_effective_wallet_balance(p_user_id::text)' in v_def) = 0 THEN
    RAISE EXCEPTION 'Withdrawal balance replacement failed';
  END IF;
  EXECUTE v_def;
END;
$migration$;