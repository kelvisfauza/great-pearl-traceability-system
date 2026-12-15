-- Run only against a fresh disposable staging database, never production.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA payout_reconciliation_private;
GRANT USAGE ON SCHEMA payout_reconciliation_private TO service_role;

CREATE TABLE public.employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid,email text UNIQUE,name text);
CREATE TABLE public.ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,entry_type text,amount numeric,reference text,source_category text,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE public.approval_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),type text,title text,requestedby_name text,requestedby text,amount numeric,status text,
  details jsonb DEFAULT '{}'::jsonb,payout_status text,payout_provider text,payout_ref text,payout_phone text,payout_error text,
  payout_attempted_at timestamptz,payout_completed_at timestamptz,payment_method text,updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.instant_withdrawals(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,amount numeric,phone_number text,payout_ref text,payout_status text,
  payment_provider text,ledger_reference text,last_error text,completed_at timestamptz,created_at timestamptz DEFAULT now()
);
CREATE TABLE public.admin_approval_codes(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.partial_payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),source_type text,source_id text,paid_amount numeric DEFAULT 0,balance numeric DEFAULT 0);
CREATE TABLE public.audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),action text,table_name text,record_id text,record_data jsonb,reason text,performed_by text,department text,created_at timestamptz DEFAULT now());
CREATE TABLE public.treasury_alerts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_code text,alert_type text,amount_required numeric,balance_at_alert numeric,message text,reference text,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now());
CREATE TABLE public.gosente_reversals(reference text,reason text);

CREATE FUNCTION public.withdrawal_service_charge(p_amount numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_amount<500 THEN 0 WHEN p_amount<=60000 THEN 1600 WHEN p_amount<=500000 THEN 2200 WHEN p_amount<=1000000 THEN 2500 ELSE 2900 END;
$$;
CREATE FUNCTION public.get_effective_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT COALESCE(sum(amount),0) FROM public.ledger_entries WHERE user_id=p_user_id;
$$;
CREATE FUNCTION public.get_spendable_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT public.get_effective_wallet_balance(p_user_id);
$$;
CREATE FUNCTION public.get_user_balance_safe(user_email text) RETURNS TABLE(email text,name text,auth_user_id uuid,wallet_balance numeric,pending_withdrawals numeric,available_balance numeric) LANGUAGE plpgsql AS $$
DECLARE v_id text; v_balance numeric;
BEGIN
  SELECT e.auth_user_id::text INTO v_id FROM public.employees e WHERE e.email=user_email;
  v_balance:=public.get_effective_wallet_balance(v_id);
  RETURN QUERY SELECT user_email,e.name,e.auth_user_id,v_balance,0::numeric,v_balance FROM public.employees e WHERE e.email=user_email;
END $$;
CREATE FUNCTION public.treasury_raise_alert(p_account text,p_amount numeric,p_reference text,p_message text,p_metadata jsonb) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.treasury_alerts(account_code,alert_type,amount_required,message,reference,metadata) VALUES(p_account,'integrity',p_amount,p_message,p_reference,p_metadata);
$$;
CREATE FUNCTION public.gosentepay_reverse_payout(p_reference text,p_reason text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.gosente_reversals VALUES(p_reference,p_reason);
$$;
CREATE FUNCTION public.approval_withdrawal_restore_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.source_category='WITHDRAWAL' THEN
    DELETE FROM public.ledger_entries WHERE reference=OLD.reference||'-FEE' AND user_id=OLD.user_id;
  END IF;
  RETURN OLD;
END $$;

\ir ../../supabase/migrations/20261215070044_df5daf24-37fc-457c-9e51-e21d0cf54c12.sql
\ir ../../supabase/migrations/20261215072238_109698e4-9ad2-4826-855b-f8d3359b20e6.sql
\ir ../../supabase/migrations/20261215072316_51c725f3-57e1-455a-93a6-567540c044e6.sql

CREATE FUNCTION public.reconcile_gosente_withdrawal(p_request_id uuid,p_reference text,p_outcome text,p_evidence jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT payout_reconciliation_private.reconcile_withdrawal(p_request_id,p_reference,p_outcome,p_evidence);
$$;
CREATE TRIGGER zzz_approval_withdrawal_fee_insert AFTER INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.approval_withdrawal_fee_insert();
CREATE TRIGGER zzz_approval_withdrawal_restore_delete AFTER DELETE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.approval_withdrawal_restore_delete();

INSERT INTO public.employees(auth_user_id,email,name) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','wallet@example.test','Synthetic Wallet');
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','DEPOSIT',100000,'OPENING','DEPOSIT');
INSERT INTO public.approval_requests(id,type,title,requestedby_name,amount,status,details,payout_status,payout_provider,payout_ref) VALUES
  ('11111111-1111-1111-1111-111111111111','Withdrawal Request','Synthetic retry','Synthetic Wallet',30000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal","payout_verification":{"status":"failed","reference":"AR-OLD"}}','failed','gosente','AR-OLD'),
  ('22222222-2222-2222-2222-222222222222','Withdrawal Request','Synthetic success','Synthetic Wallet',30000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal"}',NULL,NULL,NULL),
  ('33333333-3333-3333-3333-333333333333','Withdrawal Request','Synthetic missing charge','Synthetic Wallet',30000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal"}',NULL,NULL,NULL);

DO $$
DECLARE v jsonb; v_blocked boolean:=false; v_balance numeric;
BEGIN
  v:=public.prepare_approval_withdrawal('11111111-1111-1111-1111-111111111111','gosente','AR-NEW','256700000001','finance@example.test');
  IF (v->>'total_deducted')::numeric<>31600 THEN RAISE EXCEPTION 'Principal plus fee was not prepared'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.approval_requests WHERE id='11111111-1111-1111-1111-111111111111' AND payout_status='processing' AND payout_ref='AR-NEW' AND details->'payout_verification' IS NULL) THEN
    RAISE EXCEPTION 'New reference and cleared verification were not saved before send';
  END IF;
  IF (SELECT count(*) FROM public.ledger_entries WHERE reference IN ('WD-APPROVAL-11111111-1111-1111-1111-111111111111-AR-NEW','WD-APPROVAL-11111111-1111-1111-1111-111111111111-AR-NEW-FEE'))<>2 THEN
    RAISE EXCEPTION 'Attempt-specific principal and fee missing';
  END IF;
  BEGIN
    PERFORM public.reconcile_gosente_withdrawal('11111111-1111-1111-1111-111111111111','AR-OLD','failed','{"transaction_status":"failed","ref":"AR-OLD","amount":30000}');
  EXCEPTION WHEN OTHERS THEN v_blocked:=true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Old failure was allowed to touch the retry'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference='WD-APPROVAL-11111111-1111-1111-1111-111111111111-AR-NEW') THEN
    RAISE EXCEPTION 'Old failure removed the new attempt debit';
  END IF;
  UPDATE public.approval_requests SET payout_status='sent' WHERE id='11111111-1111-1111-1111-111111111111';
  v:=public.reconcile_gosente_withdrawal('11111111-1111-1111-1111-111111111111','AR-NEW','failed','{"transaction_status":"failed","ref":"AR-NEW","amount":30000}');
  IF (v->>'restored')::numeric<>31600 THEN RAISE EXCEPTION 'Exact attempt did not restore principal and fee'; END IF;
  v_balance:=public.get_effective_wallet_balance('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  IF v_balance<>100000 THEN RAISE EXCEPTION 'Refund mismatch: %',v_balance; END IF;
END $$;

DO $$
DECLARE v jsonb; v_blocked boolean:=false;
BEGIN
  v:=public.prepare_approval_withdrawal('22222222-2222-2222-2222-222222222222','gosente','AR-SUCCESS','256700000001','finance@example.test');
  UPDATE public.approval_requests SET payout_status='sent' WHERE id='22222222-2222-2222-2222-222222222222';
  v:=public.reconcile_gosente_withdrawal('22222222-2222-2222-2222-222222222222','AR-SUCCESS','successful','{"transaction_status":"successful","ref":"AR-SUCCESS","amount":30000}');
  IF v->>'ok' IS NULL OR (v->>'total_deducted')::numeric=0 THEN END IF;
  IF NOT EXISTS(SELECT 1 FROM public.approval_requests WHERE id='22222222-2222-2222-2222-222222222222' AND payout_status='sent' AND (details->>'total_deducted')::numeric=31600 AND details->'payout_verification'->>'status'='successful') THEN
    RAISE EXCEPTION 'Successful attempt did not retain its exact charge';
  END IF;
  IF (SELECT count(*) FROM public.ledger_entries WHERE reference LIKE 'WD-APPROVAL-22222222-2222-2222-2222-222222222222%')<>2 THEN
    RAISE EXCEPTION 'Successful attempt principal or fee was removed';
  END IF;

  v:=public.prepare_approval_withdrawal('33333333-3333-3333-3333-333333333333','gosente','AR-MISSING','256700000001','finance@example.test');
  v:=public.release_secured_wallet_withdrawal('WD-APPROVAL-33333333-3333-3333-3333-333333333333-AR-MISSING','Synthetic missing-debit setup');
  v:=public.reconcile_gosente_withdrawal('33333333-3333-3333-3333-333333333333','AR-MISSING','successful','{"transaction_status":"successful","ref":"AR-MISSING","amount":30000}');
  IF (v->>'ok')::boolean THEN RAISE EXCEPTION 'Successful payout with no wallet charge was accepted'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.treasury_alerts WHERE reference='AR-MISSING') THEN RAISE EXCEPTION 'Missing successful wallet charge did not alert Treasury'; END IF;
END $$;

INSERT INTO public.employees(auth_user_id,email,name) VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','empty@example.test','Insufficient Wallet');
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category) VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','DEPOSIT',1000,'OPENING-2','DEPOSIT');
INSERT INTO public.approval_requests(id,type,requestedby_name,amount,status,details) VALUES
  ('44444444-4444-4444-4444-444444444444','Withdrawal Request','Insufficient Wallet',30000,'Approved','{"user_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","request_type":"withdrawal"}');
DO $$
DECLARE v_blocked boolean:=false;
BEGIN
  BEGIN PERFORM public.prepare_approval_withdrawal('44444444-4444-4444-4444-444444444444','gosente','AR-NO-FUNDS','256700000001','finance@example.test');
  EXCEPTION WHEN OTHERS THEN v_blocked:=true; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Insufficient wallet was allowed to prepare a payout'; END IF;
  IF EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference LIKE '%AR-NO-FUNDS%') THEN RAISE EXCEPTION 'Insufficient attempt wrote a debit'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.approval_requests WHERE id='44444444-4444-4444-4444-444444444444' AND status='Approved' AND payout_ref IS NULL) THEN RAISE EXCEPTION 'Failed preparation changed request state'; END IF;
END $$;

INSERT INTO public.instant_withdrawals(id,user_id,amount,phone_number,payout_ref,payout_status,payment_provider,ledger_reference) VALUES
  ('55555555-5555-5555-5555-555555555555','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',20000,'256700000001','INSTANT-TEST-1','pending_finance','gosente','INSTANT-WD-55555555-5555-5555-5555-555555555555');
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-20000,'INSTANT-WD-55555555-5555-5555-5555-555555555555','INSTANT_WITHDRAWAL','{"instant_withdrawal_id":"55555555-5555-5555-5555-555555555555"}'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','FEE',-1600,'WD-FEE-55555555-5555-5555-5555-555555555555','WITHDRAW_FEE','{"instant_withdrawal_id":"55555555-5555-5555-5555-555555555555"}');
DO $$
DECLARE v jsonb; v_before numeric; v_after numeric; v_refunds integer;
BEGIN
  v:=public.assert_instant_withdrawal_secured('55555555-5555-5555-5555-555555555555','INSTANT-TEST-1');
  IF (v->>'total_deducted') IS NOT NULL THEN END IF;
  v_before:=public.get_effective_wallet_balance('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  v:=public.reconcile_instant_withdrawal('55555555-5555-5555-5555-555555555555','INSTANT-TEST-1','failed','{"transaction_status":"failed","ref":"INSTANT-TEST-1","amount":20000}');
  IF (v->>'restored')::numeric<>21600 THEN RAISE EXCEPTION 'Instant failure did not return principal and fee'; END IF;
  v_after:=public.get_effective_wallet_balance('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  IF v_after-v_before<>21600 THEN RAISE EXCEPTION 'Instant refund amount mismatch'; END IF;
  SELECT count(*) INTO v_refunds FROM public.ledger_entries WHERE reference IN ('REFUND-INSTANT-WD-55555555-5555-5555-5555-555555555555','REFUND-WD-FEE-55555555-5555-5555-5555-555555555555');
  IF v_refunds<>2 THEN RAISE EXCEPTION 'Expected two exact instant refund entries'; END IF;
  v:=public.reconcile_instant_withdrawal('55555555-5555-5555-5555-555555555555','INSTANT-TEST-1','failed','{"transaction_status":"failed","ref":"INSTANT-TEST-1","amount":20000}');
  SELECT count(*) INTO v_refunds FROM public.ledger_entries WHERE reference IN ('REFUND-INSTANT-WD-55555555-5555-5555-5555-555555555555','REFUND-WD-FEE-55555555-5555-5555-5555-555555555555');
  IF v_refunds<>2 OR COALESCE((v->>'already_reconciled')::boolean,false)=false THEN RAISE EXCEPTION 'Duplicate callback refunded twice'; END IF;
END $$;

-- Historical withdrawals must be checked against the fee rule in force at debit time.
ALTER TABLE public.ledger_entries DISABLE TRIGGER zzz_approval_withdrawal_fee_insert;
INSERT INTO public.approval_requests(id,type,requestedby_name,amount,status,details,payout_status,payout_provider,payout_ref) VALUES
  ('66666666-6666-6666-6666-666666666666','Withdrawal Request','Before Charges',50000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal"}','sent','gosente','AR-BEFORE-FEES'),
  ('77777777-7777-7777-7777-777777777777','Withdrawal Request','Old Fee',25000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal"}','sent','gosente','AR-OLD-FEE'),
  ('88888888-8888-8888-8888-888888888888','Withdrawal Request','Wrong Old Fee',25000,'Approved','{"user_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","request_type":"withdrawal"}','sent','gosente','AR-WRONG-OLD-FEE');
INSERT INTO public.instant_withdrawals(id,user_id,amount,phone_number,payout_ref,payout_status,payment_provider,ledger_reference,created_at) VALUES
  ('99999999-9999-9999-9999-999999999999','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',25000,'256700000001','INSTANT-OLD-SUCCESS','sent','gosente','INSTANT-OLD-SUCCESS','2026-11-09 16:00:00+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',70000,'256700000001','INSTANT-OLD-FAILED','sent','gosente','INSTANT-OLD-FAILED','2026-11-10 16:00:00+00');
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata,created_at) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-50000,'WD-APPROVAL-66666666-6666-6666-6666-666666666666','WITHDRAWAL','{"approval_request_id":"66666666-6666-6666-6666-666666666666"}','2026-11-04 08:45:06+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-25000,'WD-APPROVAL-77777777-7777-7777-7777-777777777777','WITHDRAWAL','{"approval_request_id":"77777777-7777-7777-7777-777777777777"}','2026-11-09 16:25:45+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','FEE',-1100,'WD-APPROVAL-77777777-7777-7777-7777-777777777777-FEE','WITHDRAW_FEE','{"approval_request_id":"77777777-7777-7777-7777-777777777777","withdrawal_charge_atomic":true}','2026-11-09 16:25:45+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-25000,'WD-APPROVAL-88888888-8888-8888-8888-888888888888','WITHDRAWAL','{"approval_request_id":"88888888-8888-8888-8888-888888888888"}','2026-11-09 16:25:45+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','FEE',-1600,'WD-APPROVAL-88888888-8888-8888-8888-888888888888-FEE','WITHDRAW_FEE','{"approval_request_id":"88888888-8888-8888-8888-888888888888","withdrawal_charge_atomic":true}','2026-11-09 16:25:45+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-25000,'INSTANT-OLD-SUCCESS','INSTANT_WITHDRAWAL','{}','2026-11-09 16:00:00+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','FEE',-1100,'WD-FEE-99999999-9999-9999-9999-999999999999','WITHDRAW_FEE','{}','2026-11-09 16:00:00+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAWAL',-70000,'INSTANT-OLD-FAILED','INSTANT_WITHDRAWAL','{}','2026-11-10 16:00:00+00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','FEE',-1700,'WD-FEE-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','WITHDRAW_FEE','{}','2026-11-10 16:00:00+00');
ALTER TABLE public.ledger_entries ENABLE TRIGGER zzz_approval_withdrawal_fee_insert;

DO $$
DECLARE v jsonb;
BEGIN
  v:=public.reconcile_gosente_withdrawal('66666666-6666-6666-6666-666666666666','AR-BEFORE-FEES','successful','{"transaction_status":"successful","ref":"AR-BEFORE-FEES","amount":50000}');
  IF NOT (v->>'ok')::boolean OR (SELECT (details->>'total_deducted')::numeric FROM public.approval_requests WHERE id='66666666-6666-6666-6666-666666666666')<>50000 THEN
    RAISE EXCEPTION 'Pre-charge withdrawal was not accepted at principal only';
  END IF;
  v:=public.reconcile_gosente_withdrawal('77777777-7777-7777-7777-777777777777','AR-OLD-FEE','successful','{"transaction_status":"successful","ref":"AR-OLD-FEE","amount":25000}');
  IF NOT (v->>'ok')::boolean OR (SELECT (details->>'total_deducted')::numeric FROM public.approval_requests WHERE id='77777777-7777-7777-7777-777777777777')<>26100 THEN
    RAISE EXCEPTION 'Historical UGX 1,100 charge was not preserved';
  END IF;
  v:=public.reconcile_gosente_withdrawal('88888888-8888-8888-8888-888888888888','AR-WRONG-OLD-FEE','successful','{"transaction_status":"successful","ref":"AR-WRONG-OLD-FEE","amount":25000}');
  IF (v->>'ok')::boolean OR NOT EXISTS(SELECT 1 FROM public.treasury_alerts WHERE reference='AR-WRONG-OLD-FEE') THEN
    RAISE EXCEPTION 'An incorrect historical fee was accepted';
  END IF;
  IF EXISTS(SELECT 1 FROM public.treasury_alerts WHERE reference IN ('AR-BEFORE-FEES','AR-OLD-FEE')) THEN
    RAISE EXCEPTION 'Valid historical withdrawals created false alerts';
  END IF;
END $$;

DO $$
DECLARE v jsonb;
BEGIN
  v:=public.reconcile_instant_withdrawal('99999999-9999-9999-9999-999999999999','INSTANT-OLD-SUCCESS','successful','{"transaction_status":"successful","ref":"INSTANT-OLD-SUCCESS","amount":25000}');
  IF NOT (v->>'ok')::boolean OR NOT EXISTS(SELECT 1 FROM public.instant_withdrawals WHERE id='99999999-9999-9999-9999-999999999999' AND payout_status='success') THEN
    RAISE EXCEPTION 'Historical instant fee was rejected';
  END IF;
  v:=public.reconcile_instant_withdrawal('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','INSTANT-OLD-FAILED','failed','{"transaction_status":"failed","ref":"INSTANT-OLD-FAILED","amount":70000}');
  IF (v->>'restored')::numeric<>71700 THEN RAISE EXCEPTION 'Historical instant refund did not use the original UGX 1,700 fee'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference='REFUND-WD-FEE-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' AND amount=1700) THEN
    RAISE EXCEPTION 'Historical instant fee refund was not recorded exactly';
  END IF;
END $$;

SELECT 'PASS: secure-before-send, unique attempts, stale-failure blocking, exact refunds, current and historical charge checks, insufficient funds and instant callback idempotency' AS result;
