DO $migration$
DECLARE
  v_definition text;
  v_old text := $$  SELECT COALESCE(sum(le.amount), 0) INTO v_balance
  FROM public.ledger_entries le
  WHERE le.user_id = v_receiver_id
    AND le.entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');$$;
  v_new text := $$  v_balance := public.get_effective_wallet_balance(v_receiver_id);$$;
BEGIN
  v_definition := pg_get_functiondef('wallet_reversal_private.execute(uuid,uuid,text)'::regprocedure);
  IF position(v_old in v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected outdated reversal balance calculation was not found';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$migration$;