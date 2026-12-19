-- Practice checks for the 2.75% overdraft access fee on wallet repayments (overdraft_repayment_position,
-- overdraft_post_repayment_fee, repay_salary_advance_from_wallet). Run ONLY on an empty practice database,
-- never on the live one: it creates its own made-up people, advances, overdrafts and wallet entries.
--   psql -d practice -f supabase/tests/overdraft_repayment_fee.sql
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role; GRANT USAGE ON SCHEMA public TO authenticated, service_role, anon;
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, name text, auth_user_id uuid);
CREATE TABLE public.ledger_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, entry_type text NOT NULL, amount numeric NOT NULL, reference text NOT NULL UNIQUE, metadata jsonb DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), source_category text DEFAULT 'OTHER', is_hidden boolean NOT NULL DEFAULT false);
CREATE TABLE public.overdraft_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, employee_email text NOT NULL, approved_limit numeric NOT NULL DEFAULT 0, outstanding_balance numeric NOT NULL DEFAULT 0, total_drawn numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active', last_used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), frozen boolean NOT NULL DEFAULT false);
CREATE TABLE public.overdraft_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id uuid NOT NULL, user_id uuid NOT NULL, transaction_type text NOT NULL, amount numeric NOT NULL, balance_after numeric NOT NULL, ledger_entry_id uuid, reference text, metadata jsonb DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.employee_salary_advances (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_email text NOT NULL, employee_name text NOT NULL, original_amount numeric NOT NULL, remaining_balance numeric NOT NULL, minimum_payment numeric NOT NULL DEFAULT 40000, reason text, status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), created_by text);
CREATE TABLE public.salary_advance_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), advance_id uuid NOT NULL, employee_email text NOT NULL, amount_paid numeric NOT NULL, salary_request_id text, payment_date timestamptz NOT NULL DEFAULT now(), approved_by text, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY; ALTER TABLE public.overdraft_accounts ENABLE ROW LEVEL SECURITY; ALTER TABLE public.employee_salary_advances ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.get_unified_user_id(input_email text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE found_auth_id text; BEGIN
  SELECT e.auth_user_id::text INTO found_auth_id FROM employees e WHERE e.email = input_email AND e.auth_user_id IS NOT NULL LIMIT 1;
  IF found_auth_id IS NOT NULL THEN RETURN found_auth_id; END IF; RETURN input_email; END $$;
CREATE FUNCTION public.get_effective_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT COALESCE(SUM(le.amount), 0) FROM public.ledger_entries le WHERE le.user_id = p_user_id
    AND le.entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT','REVERSAL','MONTHLY_SALARY','ADVANCE_RECOVERY','LOAN_DISBURSEMENT','LOAN_REPAYMENT','LOAN_RECOVERY','LOAN_RECOVERY_REVERSAL','ADVANCE_RECOVERY_REVERSAL','REFUND','CREDIT','HOST_MEETING_BONUS','MEETING_ATTENDANCE_BONUS','FEE','WITHDRAW_FEE','GOSENTE_FEE') $$;

-- >>> the migration under test (20261219102834) <<<
\ir ../migrations/20261219102834_20eee42c-bb8e-4de0-be2c-180b13b1c7f7.sql

\set ON_ERROR_STOP on
\set me '11111111-1111-4111-8111-111111111111'
\set other '22222222-2222-4222-8222-222222222222'
\set plain '33333333-3333-4333-8333-333333333333'
INSERT INTO auth.users VALUES (:'me', 'Practice@example.com'), (:'other', 'other@example.com'), (:'plain', 'plain@example.com');
INSERT INTO employees (email, name, auth_user_id) VALUES ('practice@example.com', 'Practice Person', :'me'), ('other@example.com', 'Other Person', :'other'), ('plain@example.com', 'Plain Person', :'plain');
INSERT INTO ledger_entries (user_id, entry_type, amount, reference, source_category) VALUES (:'me', 'DEPOSIT', 30000, 'SEED-1', 'DEPOSIT'), (:'plain', 'DEPOSIT', 10000, 'SEED-2', 'DEPOSIT');
INSERT INTO overdraft_accounts (id, user_id, employee_email, approved_limit) VALUES ('0d000000-0000-4000-8000-000000000001', :'me', 'practice@example.com', 50000);
INSERT INTO employee_salary_advances (id, employee_email, employee_name, original_amount, remaining_balance) VALUES
  ('ad000000-0000-4000-8000-000000000001', 'practice@example.com', 'Practice Person', 100000, 100000),
  ('ad000000-0000-4000-8000-000000000002', 'plain@example.com', 'Plain Person', 60000, 60000);

CREATE FUNCTION pg_temp.expect(label text, got jsonb, want jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT (got @> want) THEN RAISE EXCEPTION 'FAILED %: got % wanted %', label, got, want; END IF; RAISE NOTICE 'ok  %', label; END $$;
CREATE FUNCTION pg_temp.expect_raise(label text, q text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q; EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%' || want || '%' THEN RAISE EXCEPTION 'FAILED %: refused with "%"', label, SQLERRM; END IF;
  RAISE NOTICE 'ok  % (%)', label, SQLERRM; RETURN; END; RAISE EXCEPTION 'FAILED %: no refusal', label; END $$;

-- The shared rules.
SELECT pg_temp.expect('position: wallet covers it, no overdraft and no fee', overdraft_repayment_position(:'me', 30000), '{"ok":true,"overdraft_portion":0,"overdraft_fee":0}');
SELECT pg_temp.expect('position: 20,000 short costs 2.75% = 550', overdraft_repayment_position(:'me', 50000), '{"ok":true,"overdraft_portion":20000,"overdraft_fee":550}');
SELECT pg_temp.expect('position: the fee is rounded to the shilling (10,010 short = 275)', overdraft_repayment_position(:'me', 40010), '{"ok":true,"overdraft_portion":10010,"overdraft_fee":275}');
SELECT pg_temp.expect('position: shortfall plus fee must fit the limit (48,700 + 1,339 > 50,000)', overdraft_repayment_position(:'me', 78700), '{"ok":false,"code":"overdraft_room","overdraft_available":48661}');
SELECT pg_temp.expect('position: shortfall plus fee exactly at the limit is allowed (48,661 + 1,338)', overdraft_repayment_position(:'me', 78661), '{"ok":true,"overdraft_portion":48661,"overdraft_fee":1338}');
SELECT pg_temp.expect('position: no overdraft, no shortfall allowed', overdraft_repayment_position(:'plain', 10001), '{"ok":false,"code":"no_overdraft","overdraft_portion":1}');

-- Staff cannot call the shared rules directly.
SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', :'me', false);
SELECT pg_temp.expect_raise('position is not callable by staff', $$SELECT overdraft_repayment_position('11111111-1111-4111-8111-111111111111', 1000)$$, 'permission denied');
SELECT pg_temp.expect_raise('fee posting is not callable by staff', $$SELECT overdraft_post_repayment_fee('11111111-1111-4111-8111-111111111111', 'SEED-1', 1000)$$, 'permission denied');

-- Salary advance: refusals save nothing.
SELECT pg_temp.expect_raise('advance: shortfall needs the person''s agreement', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 50000, false)$$, 'Overdraft required but not authorised');
SELECT pg_temp.expect_raise('advance: beyond the overdraft limit', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 90000, true)$$, 'cannot cover');
SELECT pg_temp.expect_raise('advance: someone else''s advance', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000002', 5000, true)$$, 'Not authorised');
SELECT pg_temp.expect_raise('advance: below UGX 500', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 499, true)$$, 'Minimum');
RESET ROLE;
SELECT pg_temp.expect('nothing was saved by the refusals', jsonb_build_object('entries', (SELECT count(*) FROM ledger_entries), 'owed', (SELECT sum(remaining_balance) FROM employee_salary_advances), 'od', (SELECT count(*) FROM overdraft_transactions)), '{"entries":2,"owed":160000,"od":0}');

-- Covered by the wallet: no fee.
SET ROLE authenticated;
SELECT pg_temp.expect('advance: 10,000 from the wallet, no fee', repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 10000, false), '{"ok":true,"overdraft_portion":0,"overdraft_fee":0,"new_remaining":90000,"cleared":false}');
-- 20,000 left in the wallet; paying 40,000 takes 20,000 from overdraft with a 550 fee.
SELECT pg_temp.expect('advance: 20,000 from overdraft carries 2.75% = 550', repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 40000, true), '{"ok":true,"overdraft_portion":20000,"overdraft_fee":550,"new_remaining":50000,"cleared":false}');
RESET ROLE;
SELECT pg_temp.expect('wallet is 20,550 below zero and the overdraft owes the same', jsonb_build_object(
  'wallet', get_effective_wallet_balance(:'me'),
  'owed', (SELECT outstanding_balance FROM overdraft_accounts WHERE user_id = :'me'),
  'drawn', (SELECT total_drawn FROM overdraft_accounts WHERE user_id = :'me'),
  'fee_rows', (SELECT jsonb_agg(jsonb_build_object('amount', amount, 'cat', source_category, 'type', metadata->>'type', 'rate', metadata->'fee_rate', 'draw', metadata->'draw_amount', 'advance', metadata->>'advance_id')) FROM ledger_entries WHERE reference LIKE '%-ODFEE'),
  'od_rows', (SELECT jsonb_agg(jsonb_build_object('t', transaction_type, 'a', amount, 'after', balance_after) ORDER BY transaction_type) FROM overdraft_transactions)),
  '{"wallet":-20550,"owed":20550,"drawn":20000,"fee_rows":[{"amount":-550,"cat":"OVERDRAFT_FEE","type":"overdraft_fee","rate":0.0275,"draw":20000,"advance":"ad000000-0000-4000-8000-000000000001"}],"od_rows":[{"t":"draw","a":20000,"after":20550},{"t":"fee","a":550,"after":20550}]}');
SELECT pg_temp.expect('no 0.5% fee row exists', jsonb_build_object('old', (SELECT count(*) FROM ledger_entries WHERE source_category = 'OVERDRAFT_INTEREST')), '{"old":0}');

-- Already below zero: the whole payment is overdraft; room is 50,000 - 20,550 = 29,450.
SET ROLE authenticated;
SELECT pg_temp.expect_raise('advance: 28,700 + 789 fee does not fit 29,450', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 28700, true)$$, 'cannot cover');
SELECT pg_temp.expect('advance: 28,000 + 770 fee fits', repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 28000, true), '{"ok":true,"overdraft_portion":28000,"overdraft_fee":770,"new_remaining":22000}');
RESET ROLE;
SELECT pg_temp.expect('overdraft never passes its limit', jsonb_build_object('wallet', get_effective_wallet_balance(:'me'), 'owed', (SELECT outstanding_balance FROM overdraft_accounts WHERE user_id = :'me')), '{"wallet":-49320,"owed":49320}');

-- A frozen overdraft cannot be used; a person without one cannot go below zero.
UPDATE overdraft_accounts SET frozen = true;
INSERT INTO ledger_entries (user_id, entry_type, amount, reference, source_category) VALUES (:'me', 'DEPOSIT', 49320, 'SEED-3', 'DEPOSIT');
SET ROLE authenticated;
SELECT pg_temp.expect_raise('advance: frozen overdraft', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000001', 5000, true)$$, 'frozen');
SELECT set_config('request.jwt.claim.sub', :'plain', false);
SELECT pg_temp.expect_raise('advance: no overdraft account, shortfall refused', $$SELECT repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000002', 10500, true)$$, 'do not have an overdraft');
SELECT pg_temp.expect('advance: no overdraft account, own money still works', repay_salary_advance_from_wallet('ad000000-0000-4000-8000-000000000002', 10000, true), '{"ok":true,"overdraft_portion":0,"overdraft_fee":0,"new_remaining":50000}');
RESET ROLE;

-- The loan path (the repayment service inserts the debit itself, then asks for the fee): posting twice charges once.
UPDATE overdraft_accounts SET frozen = false;
INSERT INTO ledger_entries (user_id, entry_type, amount, reference, source_category, metadata) VALUES (:'me', 'LOAN_REPAYMENT', -12000, 'LOANREPAY-WALLET-aaaaaaaa-1', 'LOAN_REPAYMENT', '{}');
SELECT pg_temp.expect('loan: fee posted once', overdraft_post_repayment_fee(:'me', 'LOANREPAY-WALLET-aaaaaaaa-1', 12000, '{"loan_id":"aaaaaaaa-0000-4000-8000-000000000001","purpose":"a loan repayment"}'), '{"ok":true,"already":false,"overdraft_portion":12000,"overdraft_fee":330}');
SELECT pg_temp.expect('loan: asking again does not charge twice', overdraft_post_repayment_fee(:'me', 'LOANREPAY-WALLET-aaaaaaaa-1', 12000, '{"loan_id":"aaaaaaaa-0000-4000-8000-000000000001","purpose":"a loan repayment"}'), '{"ok":true,"already":true,"overdraft_fee":330}');
SELECT pg_temp.expect('loan: one fee row, wording names the loan repayment', (SELECT jsonb_build_object('n', count(*), 'amount', sum(amount), 'desc', min(metadata->>'description'), 'loan', min(metadata->>'loan_id'), 'purpose', bool_or(metadata ? 'purpose')) FROM ledger_entries WHERE reference = 'LOANREPAY-WALLET-aaaaaaaa-1-ODFEE'),
  '{"n":1,"amount":-330,"desc":"Overdraft 2.75% access fee on UGX 12,000 drawn for a loan repayment","loan":"aaaaaaaa-0000-4000-8000-000000000001","purpose":false}');
SELECT pg_temp.expect_raise('loan: a fee cannot be posted against another person''s repayment', $$SELECT overdraft_post_repayment_fee('22222222-2222-4222-8222-222222222222', 'LOANREPAY-WALLET-aaaaaaaa-1', 12000)$$, 'not found');
SELECT 'ALL PRACTICE CHECKS PASSED' AS result;
