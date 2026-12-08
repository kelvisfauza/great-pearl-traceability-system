-- All financial tests run in rolled-back subtransactions; no external sends.
DO $$
DECLARE v_run_id uuid := 'b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81'; result jsonb;
 before_fund numeric; after_fund numeric; before_ledger integer; after_ledger integer;
 before_pending integer; after_pending integer; notices integer; old_credits jsonb; test_id uuid; credited_total numeric;
BEGIN
 IF has_function_privilege('authenticated','public.apply_loyalty_arrears(uuid)','EXECUTE') OR has_function_privilege('anon','public.apply_loyalty_arrears(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Client role can execute financial reconciliation'; END IF;
 IF NOT has_function_privilege('service_role','public.apply_loyalty_arrears(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Trusted server cannot execute reconciliation'; END IF;
 SELECT balance INTO before_fund FROM public.treasury_accounts WHERE code='loyalty_fund';
 SELECT count(*) INTO before_ledger FROM public.ledger_entries;
 SELECT count(*) INTO before_pending FROM public.loyalty_daily_accruals WHERE credited=false;
 SELECT jsonb_agg(to_jsonb(le) ORDER BY le.id) INTO old_credits FROM public.ledger_entries le WHERE reference LIKE 'LOYALTY-DAILY-%';
 BEGIN
   result:=public.apply_loyalty_arrears(v_run_id);
   IF (result->>'amount')::numeric<>86975 OR (result->>'items')::integer<>537 OR (result->>'recipients')::integer<>15 THEN RAISE EXCEPTION 'Expected 537 accruals, 15 employees and UGX 86,975'; END IF;
   SELECT balance INTO after_fund FROM public.treasury_accounts WHERE code='loyalty_fund';
   IF before_fund-after_fund<>86975 THEN RAISE EXCEPTION 'Treasury debit must equal UGX 86,975'; END IF;
   IF (SELECT sum(amount) FROM public.loyalty_arrears_receipts WHERE run_id=v_run_id)<>86975 THEN RAISE EXCEPTION 'Receipt total mismatch'; END IF;
   IF (SELECT jsonb_agg(to_jsonb(le) ORDER BY le.id) FROM public.ledger_entries le WHERE reference LIKE 'LOYALTY-DAILY-%') IS DISTINCT FROM old_credits THEN RAISE EXCEPTION 'Existing daily credits were altered'; END IF;
   SELECT count(*) INTO after_pending FROM public.loyalty_daily_accruals WHERE credited=false;
   IF before_pending-after_pending<>537 THEN RAISE EXCEPTION 'Only captured accruals may be linked'; END IF;
   SELECT count(*) INTO after_ledger FROM public.ledger_entries;
   result:=public.apply_loyalty_arrears(v_run_id);
   IF result->>'replayed'<>'true' OR (SELECT count(*) FROM public.ledger_entries)<>after_ledger THEN RAISE EXCEPTION 'Replay created another credit'; END IF;
   SELECT count(*) INTO notices FROM public.claim_loyalty_arrears_notice(v_run_id);
   IF notices<>1 THEN RAISE EXCEPTION 'Committed-credit receipt could not be claimed'; END IF;
   IF (SELECT count(*) FROM public.loyalty_arrears_receipts WHERE run_id=v_run_id AND email_state='processing')<>1 THEN RAISE EXCEPTION 'Notice claim is not unique'; END IF;
   RAISE EXCEPTION USING MESSAGE='rollback_success_fixture',ERRCODE='ZL001';
 EXCEPTION WHEN SQLSTATE 'ZL001' THEN NULL;
 END;
 IF (SELECT count(*) FROM public.ledger_entries)<>before_ledger OR (SELECT balance FROM public.treasury_accounts WHERE code='loyalty_fund')<>before_fund THEN RAISE EXCEPTION 'Financial test leaked changes'; END IF;
 BEGIN
   UPDATE public.system_settings SET setting_value=setting_value||'{"suspended":true,"mode":"off"}'::jsonb WHERE setting_key='loyalty_awards';
   BEGIN
     PERFORM public.apply_loyalty_arrears(v_run_id);
     RAISE EXCEPTION USING MESSAGE='Suspension did not block',ERRCODE='ZL002';
   EXCEPTION WHEN raise_exception THEN
     IF SQLERRM NOT LIKE 'Loyalty is suspended%' THEN RAISE; END IF;
   END;
   RAISE EXCEPTION USING MESSAGE='rollback_suspension_fixture',ERRCODE='ZL001';
 EXCEPTION WHEN SQLSTATE 'ZL001' THEN NULL;
 END;
 BEGIN
   UPDATE public.treasury_accounts SET balance=0 WHERE code='loyalty_fund';
   BEGIN
     PERFORM public.apply_loyalty_arrears(v_run_id);
     RAISE EXCEPTION USING MESSAGE='Empty Treasury did not block',ERRCODE='ZL002';
   EXCEPTION WHEN raise_exception THEN
     IF SQLERRM NOT LIKE 'TREASURY_INSUFFICIENT%' THEN RAISE; END IF;
   END;
   RAISE EXCEPTION USING MESSAGE='rollback_funding_fixture',ERRCODE='ZL001';
 EXCEPTION WHEN SQLSTATE 'ZL001' THEN NULL;
 END;
 BEGIN
   INSERT INTO public.loyalty_daily_accruals(user_id,activity_type,amount,accrual_date,metadata)
   VALUES('48c1c62f-b587-4441-ba8d-06048582bac8','data_entry',100,'2099-01-01','{"test_fixture":true}') RETURNING id INTO test_id;
   SELECT sum(total) INTO credited_total FROM public.credit_daily_loyalty('2099-01-01');
   IF credited_total<>100 OR NOT (SELECT credited FROM public.loyalty_daily_accruals WHERE id=test_id) THEN RAISE EXCEPTION 'First daily collection was not linked'; END IF;
   INSERT INTO public.loyalty_daily_accruals(user_id,activity_type,amount,accrual_date,metadata,created_at)
   VALUES('48c1c62f-b587-4441-ba8d-06048582bac8','data_entry',200,'2099-01-01','{"test_fixture":true}',clock_timestamp()) RETURNING id INTO test_id;
   SELECT sum(total) INTO credited_total FROM public.credit_daily_loyalty('2099-01-01');
   IF credited_total<>200 OR NOT (SELECT credited FROM public.loyalty_daily_accruals WHERE id=test_id) THEN RAISE EXCEPTION 'Later daily accrual was marked paid without a new credit'; END IF;
   IF (SELECT sum(amount) FROM public.ledger_entries WHERE reference LIKE 'LOYALTY-DAILY-2099-01-01-%')<>300 THEN RAISE EXCEPTION 'Daily credits must equal exactly 300'; END IF;
   IF (SELECT count(*) FROM public.credit_daily_loyalty('2099-01-01'))<>0 THEN RAISE EXCEPTION 'Daily retry returned a second payment'; END IF;
   RAISE EXCEPTION USING MESSAGE='rollback_daily_fixture',ERRCODE='ZL001';
 EXCEPTION WHEN SQLSTATE 'ZL001' THEN NULL;
 END;
 IF (SELECT status FROM public.loyalty_arrears_runs WHERE id=v_run_id)<>'prepared' OR (SELECT count(*) FROM public.loyalty_arrears_receipts WHERE run_id=v_run_id)<>0 THEN RAISE EXCEPTION 'Tests left a paid run or notifications'; END IF;
END $$;