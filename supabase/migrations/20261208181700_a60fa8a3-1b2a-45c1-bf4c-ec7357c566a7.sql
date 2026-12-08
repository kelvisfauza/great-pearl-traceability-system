DO $do$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('grn_settlement_private.post_grn_cash_settlement(uuid,numeric,text,date,text,text,text)'::regprocedure) INTO src;
  src := replace(src, E'amount_paid_ugx=v_amount, balance_ugx=0,', 'amount_paid_ugx=v_amount,');
  IF position('balance_ugx=0' in src) > 0 THEN RAISE EXCEPTION 'patch did not apply'; END IF;
  EXECUTE src;
END $do$;