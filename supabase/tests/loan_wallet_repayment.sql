-- Practice checks for loan repayment from the wallet (loan_early_payoff, loan_wallet_repayment_quote,
-- repay_loan_from_wallet). Run ONLY on an empty practice database, never on the live one: it creates its own
-- made-up people, loans and wallet entries, copies of the live loan guard and installment triggers, then applies
-- the migration 20261219101506 before the checks:
--   psql -d practice -f supabase/tests/loan_wallet_repayment.sql   (after loading that migration where marked)

-- A practice database with made-up people and loans only. Nothing here touches live records.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role; GRANT USAGE ON SCHEMA public TO authenticated, service_role, anon;
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, name text, auth_user_id uuid, wallet_locked_amount numeric NOT NULL DEFAULT 0);
CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid NOT NULL, employee_email text NOT NULL, employee_name text NOT NULL,
  loan_amount numeric NOT NULL, interest_rate numeric NOT NULL, total_repayable numeric NOT NULL, duration_months integer NOT NULL,
  paid_amount numeric DEFAULT 0, remaining_balance numeric NOT NULL, status text NOT NULL DEFAULT 'pending_guarantor',
  guarantor_email text, guarantor2_email text, guarantor_approved boolean DEFAULT false, guarantor_declined boolean DEFAULT false, guarantor_approved_at timestamptz, guarantor_approval_code text,
  guarantor2_approved boolean DEFAULT false, guarantor2_declined boolean DEFAULT false, guarantor2_approved_at timestamptz, guarantor2_approval_code text,
  admin_rejection_reason text, start_date date, penalty_amount numeric DEFAULT 0, is_defaulted boolean DEFAULT false, loan_type text NOT NULL DEFAULT 'quick',
  terms_accepted boolean NOT NULL DEFAULT false, terms_accepted_at timestamptz, terms_version text, terms_signature text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.loan_repayments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid, installment_number integer, amount_due numeric, amount_paid numeric DEFAULT 0, due_date date, paid_date date, status text DEFAULT 'pending', deducted_from text, payment_reference text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), penalty_applied numeric, overdue_days integer);
CREATE TABLE public.ledger_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, entry_type text NOT NULL, amount numeric NOT NULL, reference text NOT NULL UNIQUE, metadata jsonb DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), source_category text DEFAULT 'OTHER', is_hidden boolean NOT NULL DEFAULT false);
CREATE TABLE public.pending_commitments (user_id text, amount numeric);
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY; ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY; ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.loans TO authenticated; GRANT SELECT ON public.ledger_entries, public.loan_repayments TO authenticated;

CREATE FUNCTION public.get_current_user_email() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT email FROM auth.users WHERE id = auth.uid() $$;
CREATE FUNCTION public.is_current_user_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.user_has_permission(p text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.sg_is_automation() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT auth.uid() IS NULL OR current_setting('role', true) = 'service_role' $$;
CREATE POLICY own ON public.loans FOR ALL TO authenticated USING (lower(employee_email) = lower(public.get_current_user_email()));
CREATE FUNCTION public.get_unified_user_id(input_email text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE found_auth_id text; BEGIN
  SELECT e.auth_user_id::text INTO found_auth_id FROM employees e WHERE e.email = input_email AND e.auth_user_id IS NOT NULL LIMIT 1;
  IF found_auth_id IS NOT NULL THEN RETURN found_auth_id; END IF; RETURN input_email; END $$;
CREATE FUNCTION public.get_effective_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT COALESCE(SUM(le.amount), 0) FROM public.ledger_entries le WHERE le.user_id = p_user_id
    AND le.entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT','REVERSAL','MONTHLY_SALARY','ADVANCE_RECOVERY','LOAN_DISBURSEMENT','LOAN_REPAYMENT','LOAN_RECOVERY','LOAN_RECOVERY_REVERSAL','ADVANCE_RECOVERY_REVERSAL','REFUND','CREDIT','HOST_MEETING_BONUS','MEETING_ATTENDANCE_BONUS','FEE','WITHDRAW_FEE','GOSENTE_FEE') $$;
CREATE FUNCTION public.get_pending_wallet_commitments(p_user_id text, p_user_email text DEFAULT NULL) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT COALESCE(SUM(amount), 0) FROM public.pending_commitments WHERE user_id = p_user_id $$;

-- The live guard on borrower edits to a loan, copied as it stands.
CREATE FUNCTION public.sg_guard_loan_self_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  allowed text[] := ARRAY['guarantor_approved','guarantor_approved_at','guarantor_declined','guarantor_approval_code','guarantor2_approved','guarantor2_approved_at','guarantor2_declined','guarantor2_approval_code','admin_rejection_reason','status','updated_at'];
  v_email text := lower(coalesce(public.get_current_user_email(), ''));
BEGIN
  IF public.sg_is_automation() THEN RETURN NEW; END IF;
  IF public.is_current_user_admin() OR public.user_has_permission('Finance') THEN RETURN NEW; END IF;
  IF current_setting('app.loan_counter_accept', true) = OLD.id::text THEN RETURN NEW; END IF;
  IF (to_jsonb(OLD) - allowed) IS DISTINCT FROM (to_jsonb(NEW) - allowed) THEN
    RAISE EXCEPTION 'Only Finance/Admin may change loan amounts, balances, interest or approval fields.';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('cancelled','declined','pending','pending_admin','pending_guarantor','guarantor_declined') THEN
    RAISE EXCEPTION 'Only Finance/Admin may set loan status to %.', NEW.status;
  END IF;
  RETURN NEW;
END; $function$;
CREATE TRIGGER zz_sg_guard_loan_self_update BEFORE UPDATE ON public.loans FOR EACH ROW EXECUTE FUNCTION public.sg_guard_loan_self_update();

-- The live re-spreading of installment payments, copied as it stands.
CREATE FUNCTION public.cascade_loan_repayment_allocation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_loan_id UUID; v_total_paid NUMERIC; v_inst RECORD; v_remaining NUMERIC; v_apply NUMERIC; v_today DATE := CURRENT_DATE;
BEGIN
  v_loan_id := COALESCE(NEW.loan_id, OLD.loan_id);
  SELECT COALESCE(SUM(amount_paid), 0) INTO v_total_paid FROM loan_repayments WHERE loan_id = v_loan_id;
  v_remaining := v_total_paid;
  FOR v_inst IN SELECT id, installment_number, amount_due, due_date FROM loan_repayments WHERE loan_id = v_loan_id ORDER BY installment_number ASC LOOP
    v_apply := LEAST(v_remaining, v_inst.amount_due); v_remaining := v_remaining - v_apply;
    UPDATE loan_repayments SET amount_paid = v_apply,
      status = CASE WHEN v_apply >= v_inst.amount_due THEN 'paid' WHEN v_apply > 0 AND v_inst.due_date < v_today THEN 'overdue' WHEN v_inst.due_date < v_today THEN 'overdue' ELSE 'pending' END,
      paid_date = CASE WHEN v_apply >= v_inst.amount_due THEN COALESCE(paid_date, v_today) ELSE NULL END
    WHERE id = v_inst.id AND (amount_paid IS DISTINCT FROM v_apply OR status IS DISTINCT FROM CASE WHEN v_apply >= v_inst.amount_due THEN 'paid' WHEN v_inst.due_date < v_today THEN 'overdue' ELSE 'pending' END);
  END LOOP;
  RETURN NULL;
END; $function$;
CREATE TRIGGER trg_cascade_loan_repayment_allocation AFTER INSERT OR UPDATE ON public.loan_repayments FOR EACH ROW EXECUTE FUNCTION public.cascade_loan_repayment_allocation();

-- >>> load supabase/migrations/20261219101506_*.sql here <<<
\ir ../migrations/20261219101506_d7ab473d-b88d-4892-bf31-5827c42d5824.sql

\set ON_ERROR_STOP on
\set me '11111111-1111-4111-8111-111111111111'
\set other '22222222-2222-4222-8222-222222222222'
INSERT INTO auth.users VALUES (:'me', 'Practice@example.com'), (:'other', 'other@example.com');
INSERT INTO employees (email, name, auth_user_id) VALUES ('practice@example.com', 'Practice Person', :'me'), ('other@example.com', 'Other Person', :'other');
-- L1: long-term 210,000 at 10%, 5 months, started 90 days ago, 113,400 paid (2 of 5 installments of 56,700).
INSERT INTO loans (id, employee_id, employee_email, employee_name, loan_amount, interest_rate, total_repayable, duration_months, paid_amount, remaining_balance, status, start_date, loan_type)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001', :'me', 'practice@example.com', 'Practice Person', 210000, 10, 283500, 5, 113400, 170100, 'active', (now() AT TIME ZONE 'Africa/Kampala')::date - 90, 'long_term'),
-- L2: business 260,000 at 8%, held 117 days: early figure (114,920) is above the scheduled balance (75,400).
       ('aaaaaaaa-0000-4000-8000-000000000002', :'me', 'practice@example.com', 'Practice Person', 260000, 8, 301600, 4, 226200, 75400, 'active', (now() AT TIME ZONE 'Africa/Kampala')::date - 117, 'business'),
-- L3: someone else's loan.
       ('aaaaaaaa-0000-4000-8000-000000000003', :'other', 'other@example.com', 'Other Person', 100000, 10, 120000, 2, 0, 120000, 'active', (now() AT TIME ZONE 'Africa/Kampala')::date - 10, 'quick'),
-- L4: penalised quick loan: 100,000, 20 days, nothing paid, 8,000 penalty already charged.
       ('aaaaaaaa-0000-4000-8000-000000000004', :'me', 'practice@example.com', 'Practice Person', 100000, 10, 120000, 2, 0, 128000, 'active', (now() AT TIME ZONE 'Africa/Kampala')::date - 20, 'quick'),
-- L5: not yet active.
       ('aaaaaaaa-0000-4000-8000-000000000005', :'me', 'practice@example.com', 'Practice Person', 100000, 10, 120000, 2, 0, 120000, 'pending_admin', NULL, 'quick');
UPDATE loans SET penalty_amount = 8000 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000004';
INSERT INTO loan_repayments (loan_id, installment_number, amount_due, amount_paid, due_date, status)
SELECT 'aaaaaaaa-0000-4000-8000-000000000001', n, 56700, CASE WHEN n <= 2 THEN 56700 ELSE 0 END, (now() AT TIME ZONE 'Africa/Kampala')::date - 90 + 30 * n, CASE WHEN n <= 2 THEN 'paid' ELSE 'pending' END FROM generate_series(1, 5) n;
INSERT INTO ledger_entries (user_id, entry_type, amount, reference, source_category) VALUES (:'me', 'DEPOSIT', 300000, 'SEED-1', 'DEPOSIT');

CREATE FUNCTION pg_temp.expect(label text, got jsonb, want jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT (got @> want) THEN RAISE EXCEPTION 'FAILED %: got % wanted %', label, got, want; END IF; RAISE NOTICE 'ok  %', label; END $$;
CREATE FUNCTION pg_temp.expect_raise(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q; EXCEPTION WHEN others THEN RAISE NOTICE 'ok  % (%)', label, SQLERRM; RETURN; END; RAISE EXCEPTION 'FAILED %: no refusal', label; END $$;

-- Sign in as the practice borrower.
SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', :'me', false);

-- The borrower cannot change loan figures directly.
SELECT pg_temp.expect_raise('direct edit of a balance is refused', $$UPDATE loans SET remaining_balance = 0, paid_amount = 283500 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'$$);
SELECT pg_temp.expect_raise('payoff helper is not callable by staff', $$SELECT loan_early_payoff_by_id('aaaaaaaa-0000-4000-8000-000000000001')$$);

-- Quotes.
SELECT pg_temp.expect('quote: 210,000 - 113,400 + 90 days interest 63,000 = 159,600', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000001'), '{"ok":true,"payoff":159600,"remaining":170100,"wallet_available":300000}');
SELECT pg_temp.expect('quote: never more than the scheduled balance', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000002'), '{"ok":true,"payoff":75400}');
SELECT pg_temp.expect('quote: penalties already charged are owed (100,000 + 6,667 + 8,000)', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000004'), '{"ok":true,"payoff":114667}');
SELECT pg_temp.expect('quote: another person''s loan is not found', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000003'), '{"ok":false,"code":"not_found"}');
SELECT pg_temp.expect('quote: a loan not yet active is closed', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000005'), '{"ok":false,"code":"not_active"}');

-- Refusals: nothing may be saved by any of these.
SELECT pg_temp.expect('pay: another person''s loan', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000003', 1000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 110000), '{"ok":false,"code":"not_found"}');
SELECT pg_temp.expect('pay: a stale payoff figure', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 50000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 150000), '{"ok":false,"code":"payoff_changed","payoff":159600}');
SELECT pg_temp.expect('pay: more than the payoff', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 159601, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":false,"code":"amount"}');
SELECT pg_temp.expect('pay: below UGX 500', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 499, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":false,"code":"amount"}');
SELECT pg_temp.expect('pay: part shillings', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 1000.5, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":false,"code":"amount"}');
SELECT pg_temp.expect('pay: not active', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000005', 1000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 120000), '{"ok":false,"code":"not_active"}');
SELECT pg_temp.expect_raise('pay: a reference for a different loan', $$SELECT repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 1000, 'LOANREPAY-WALLET-bbbbbbbb-1797672000000-AB12', 159600)$$);
SELECT pg_temp.expect_raise('pay: a made-up reference', $$SELECT repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 1000, 'SEED-1', 159600)$$);
RESET ROLE;
SELECT pg_temp.expect('nothing was saved by the refusals', jsonb_build_object('entries', (SELECT count(*) FROM ledger_entries), 'paid', (SELECT sum(paid_amount) FROM loans)), '{"entries":1,"paid":339600}');

-- Money promised to a waiting withdrawal and locked money cannot pay a loan.
INSERT INTO pending_commitments VALUES (:'me', 200000); UPDATE employees SET wallet_locked_amount = 60000 WHERE email = 'practice@example.com';
SET ROLE authenticated;
SELECT pg_temp.expect('pay: only 40,000 is free', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 50000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":false,"code":"insufficient","wallet_available":40000}');
RESET ROLE;
DELETE FROM pending_commitments; UPDATE employees SET wallet_locked_amount = 0;

-- A part payment: 60,000 covers installment 3 (56,700) and 3,300 of installment 4.
SET ROLE authenticated;
SELECT pg_temp.expect('pay: part payment', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 60000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":true,"already":false,"new_paid_amount":173400,"new_remaining_balance":110100,"is_fully_paid":false}');
SELECT pg_temp.expect('pay: the same payment again is not taken twice', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 60000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12', 159600), '{"ok":true,"already":true,"amount":60000,"new_remaining_balance":110100}');
RESET ROLE;
SELECT pg_temp.expect('one debit of 60,000 with the treasury details', (SELECT jsonb_build_object('n', count(*), 'amount', sum(amount), 'meta', min(metadata::text)::jsonb) FROM ledger_entries WHERE reference LIKE 'LOANREPAY-%'), '{"n":1,"amount":-60000,"meta":{"loan_id":"aaaaaaaa-0000-4000-8000-000000000001","method":"wallet","paid_before":113400,"close_loan":false,"uses_overdraft":false,"bypass_treasury_check":true}}');
SELECT pg_temp.expect('installments: 3 paid, 4 part paid, 5 untouched', (SELECT jsonb_agg(jsonb_build_object('n', installment_number, 'paid', amount_paid, 'status', status) ORDER BY installment_number) FROM loan_repayments), '[{"n":1,"paid":56700,"status":"paid"},{"n":2,"paid":56700,"status":"paid"},{"n":3,"paid":56700,"status":"paid"},{"n":4,"paid":3300,"status":"pending"},{"n":5,"paid":0,"status":"pending"}]');

-- Paying it off: 210,000 - 173,400 + 63,000 = 99,600 closes a loan whose schedule still shows 110,100.
SET ROLE authenticated;
SELECT pg_temp.expect('quote after the part payment', loan_wallet_repayment_quote('aaaaaaaa-0000-4000-8000-000000000001'), '{"payoff":99600,"wallet_available":240000}');
SELECT pg_temp.expect('pay: UGX 500 does not close a loan', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 500, 'LOANREPAY-WALLET-aaaaaaaa-1797672000001-AB13', 99600), '{"ok":true,"is_fully_paid":false,"new_remaining_balance":109600}');
SELECT pg_temp.expect('pay: the full payoff closes it', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 99100, 'LOANREPAY-WALLET-aaaaaaaa-1797672000002-AB14', 99100), '{"ok":true,"is_fully_paid":true,"new_remaining_balance":0,"new_paid_amount":273000}');
SELECT pg_temp.expect('pay: a closed loan takes nothing more', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 1000, 'LOANREPAY-WALLET-aaaaaaaa-1797672000003-AB15', 0), '{"ok":false,"code":"not_active"}');
SELECT pg_temp.expect('pay: repeating the closing payment is answered as already paid', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000001', 99100, 'LOANREPAY-WALLET-aaaaaaaa-1797672000002-AB14', 99100), '{"ok":true,"already":true,"is_fully_paid":true}');
RESET ROLE;
SELECT pg_temp.expect('loan closed, every installment paid, wallet down by exactly what was paid', jsonb_build_object(
  'status', (SELECT status FROM loans WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'open_installments', (SELECT count(*) FROM loan_repayments WHERE status <> 'paid'),
  'wallet', get_effective_wallet_balance(:'me'),
  'close_flag', (SELECT metadata->'close_loan' FROM ledger_entries WHERE reference = 'LOANREPAY-WALLET-aaaaaaaa-1797672000002-AB14')),
  '{"status":"completed","open_installments":0,"wallet":140400,"close_flag":true}');

-- More than the wallet holds: 140,400 left, penalised loan needs 114,667, then the next one is short.
SET ROLE authenticated;
SELECT pg_temp.expect('pay: penalised loan closes only with the penalty', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000004', 114667, 'LOANREPAY-WALLET-aaaaaaaa-1797672000004-AB16', 114667), '{"ok":true,"is_fully_paid":true}');
SELECT pg_temp.expect('pay: wallet short, nothing taken', repay_loan_from_wallet('aaaaaaaa-0000-4000-8000-000000000002', 75400, 'LOANREPAY-WALLET-aaaaaaaa-1797672000005-AB17', 75400), '{"ok":false,"code":"insufficient","wallet_available":25733}');
RESET ROLE;
SELECT pg_temp.expect('final wallet', jsonb_build_object('wallet', get_effective_wallet_balance(:'me'), 'debits', (SELECT count(*) FROM ledger_entries WHERE amount < 0)), '{"wallet":25733,"debits":4}');
SELECT 'ALL PRACTICE CHECKS PASSED' AS result;
