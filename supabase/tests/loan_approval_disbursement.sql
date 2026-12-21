-- Practice checks for approving a loan and paying it into the wallet (approve_loan_and_disburse).
-- Run ONLY on an empty practice database, never on the live one: it creates its own made-up people and loans
-- and copies of the live loan approval guard, then loads the two migrations where marked:
--   psql -d practice -f supabase/tests/loan_approval_disbursement.sql
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA loan_approval_private;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role, anon; GRANT USAGE ON SCHEMA public TO authenticated, service_role, anon;
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, name text, auth_user_id uuid, role text DEFAULT 'User', status text DEFAULT 'Active', disabled boolean DEFAULT false, salary numeric DEFAULT 0);
CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_email text NOT NULL, employee_name text NOT NULL,
  loan_amount numeric NOT NULL, original_loan_amount numeric, interest_rate numeric NOT NULL DEFAULT 10, total_repayable numeric NOT NULL, duration_months integer NOT NULL DEFAULT 1,
  remaining_balance numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'pending_guarantor', loan_type text NOT NULL DEFAULT 'quick', repayment_frequency text DEFAULT 'monthly',
  guarantor_email text, guarantor2_email text, guarantor_approved boolean DEFAULT false, guarantor_declined boolean DEFAULT false, guarantor2_approved boolean DEFAULT false, guarantor2_declined boolean DEFAULT false,
  admin_approved boolean DEFAULT false, admin_approved_by text, admin_approved_at timestamptz, admin_rejection_reason text,
  start_date date, end_date date, next_deduction_date date, disbursed_amount numeric,
  terms_accepted boolean NOT NULL DEFAULT false, terms_signature text, revision_amount numeric, revision_signed_at timestamptz, revision_signature text, revision_declined_reason text,
  is_topup boolean DEFAULT false, parent_loan_id uuid, topup_installment_deduction numeric NOT NULL DEFAULT 0, topup_settled_installments jsonb NOT NULL DEFAULT '[]', risk_cover_fee numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.loan_repayments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid, installment_number integer, amount_due numeric, amount_paid numeric DEFAULT 0, due_date date, paid_date date, status text DEFAULT 'pending', deducted_from text, payment_reference text);
CREATE TABLE public.ledger_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, entry_type text NOT NULL, amount numeric NOT NULL, reference text NOT NULL UNIQUE, metadata jsonb DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY; ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY; ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.loans, public.loan_repayments, public.ledger_entries, public.employees TO authenticated;

CREATE FUNCTION public.get_current_user_email() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT email FROM auth.users WHERE id = auth.uid() $$;
-- The live administrator check, copied as it stands.
CREATE FUNCTION public.is_current_user_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.employees WHERE auth_user_id = auth.uid() AND role = ANY (ARRAY['Admin','Administrator','Super Admin','Managing Director']) AND status = 'Active' AND COALESCE(disabled, false) = false) $$;
CREATE POLICY admins ON public.loans FOR ALL TO authenticated USING (public.is_current_user_admin());
-- The live access rules that matter here: administrators read, add and change installments (nobody deletes them),
-- manage wallet entries and read staff records; everyone else reads only their own staff record.
CREATE POLICY admins_read ON public.loan_repayments FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE POLICY admins_add ON public.loan_repayments FOR INSERT TO authenticated WITH CHECK (public.is_current_user_admin());
CREATE POLICY admins_change ON public.loan_repayments FOR UPDATE TO authenticated USING (public.is_current_user_admin());
CREATE POLICY admins ON public.ledger_entries FOR ALL TO authenticated USING (public.is_current_user_admin());
CREATE POLICY admins ON public.employees FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE POLICY self ON public.employees FOR SELECT TO authenticated USING (auth_user_id = auth.uid());

-- The live loan approval guard, copied as it stands.
CREATE FUNCTION loan_approval_private.guard_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE actor text := lower(coalesce(public.get_current_user_email(),'')); required_guarantors integer;
BEGIN
 IF TG_OP='INSERT' THEN RETURN NEW; END IF;
 IF NOT ((NEW.admin_approved IS TRUE AND OLD.admin_approved IS NOT TRUE) OR (NEW.status IN ('approved','active','disbursed') AND OLD.status NOT IN ('approved','active','disbursed','completed','paid_off','defaulted','topped_up'))) THEN RETURN NEW; END IF;
 IF current_setting('role',true)='service_role' OR (auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin')) THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NOT coalesce(public.is_current_user_admin(),false) THEN RAISE EXCEPTION 'Only signed-in administrators can approve loans'; END IF;
 IF actor=lower(coalesce(OLD.employee_email,'')) THEN RAISE EXCEPTION 'You cannot approve your own loan'; END IF;
 IF actor IN (lower(coalesce(OLD.guarantor_email,'')),lower(coalesce(OLD.guarantor2_email,''))) THEN RAISE EXCEPTION 'You cannot approve a loan you guaranteed'; END IF;
 IF OLD.status <> 'pending_admin' OR coalesce(OLD.admin_approved,false) THEN RAISE EXCEPTION 'This loan is not awaiting administrator approval'; END IF;
 required_guarantors := CASE coalesce(OLD.loan_type,'quick') WHEN 'pure_salary' THEN 0 WHEN 'business' THEN 2 ELSE 1 END;
 IF coalesce(OLD.is_topup,false) THEN required_guarantors := least(required_guarantors,1); END IF;
 IF required_guarantors>=1 AND (nullif(trim(OLD.guarantor_email),'') IS NULL OR OLD.guarantor_approved IS NOT TRUE OR coalesce(OLD.guarantor_declined,false) OR lower(OLD.guarantor_email)=lower(OLD.employee_email)) THEN RAISE EXCEPTION 'The required guarantor must approve first'; END IF;
 IF required_guarantors>=2 AND (nullif(trim(OLD.guarantor2_email),'') IS NULL OR OLD.guarantor2_approved IS NOT TRUE OR coalesce(OLD.guarantor2_declined,false) OR lower(OLD.guarantor2_email) IN (lower(OLD.employee_email),lower(OLD.guarantor_email))) THEN RAISE EXCEPTION 'Both distinct guarantors must approve first'; END IF;
 IF OLD.terms_accepted IS NOT TRUE OR nullif(trim(OLD.terms_signature),'') IS NULL THEN RAISE EXCEPTION 'The borrower must sign the loan terms first'; END IF;
 IF OLD.revision_amount IS NOT NULL AND (OLD.revision_signed_at IS NULL OR nullif(trim(OLD.revision_signature),'') IS NULL OR nullif(trim(OLD.revision_declined_reason),'') IS NOT NULL) THEN RAISE EXCEPTION 'The borrower must accept and sign the revised terms first'; END IF;
 NEW.admin_approved_by := public.get_current_user_email(); NEW.admin_approved_at := now();
 RETURN NEW;
END $function$;
CREATE TRIGGER loan_admin_decision_guard BEFORE UPDATE ON public.loans FOR EACH ROW EXECUTE FUNCTION loan_approval_private.guard_decision();
-- A stand-in for the treasury check: a wallet credit marked to fail is refused, as an empty lending account would.
CREATE FUNCTION public.practice_treasury_check() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.metadata->>'loan_id' = 'aaaaaaaa-0000-4000-8000-000000000006' THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT'; END IF; RETURN NEW; END $$;
CREATE TRIGGER practice_treasury_check BEFORE INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.practice_treasury_check();

-- >>> the routine under test <<<
\ir ../migrations/20261221122811_1184cfec-cf36-4056-94df-24ea82aec76e.sql
\ir ../migrations/20261221123000_3c8fdbf7-b67c-4f42-8bd6-98d765848eb0.sql

\set ON_ERROR_STOP on
\set admin '11111111-1111-4111-8111-111111111111'
\set borrower '22222222-2222-4222-8222-222222222222'
\set staff '33333333-3333-4333-8333-333333333333'
INSERT INTO auth.users VALUES (:'admin', 'admin@example.com'), (:'borrower', 'borrower@example.com'), (:'staff', 'staff@example.com');
INSERT INTO employees (email, name, auth_user_id, role) VALUES ('admin@example.com', 'Ada Admin', :'admin', 'Administrator'), ('borrower@example.com', 'Ben Borrower', :'borrower', 'User'), ('staff@example.com', 'Sam Staff', :'staff', 'User'), ('nowallet@example.com', 'No Wallet', NULL, 'User');
-- L1: ready. 100,000 asked + 10,000 fee, 5,000 risk cover: 95,000 reaches the wallet. Two installments of 66,000.
INSERT INTO loans (id, employee_email, employee_name, loan_amount, total_repayable, duration_months, status, guarantor_email, guarantor_approved, terms_accepted, terms_signature, risk_cover_fee) VALUES
 ('aaaaaaaa-0000-4000-8000-000000000001', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_admin', 'staff@example.com', true, true, 'Ben Borrower', 5000),
-- L2: the administrator's own loan. L3: guaranteed by the administrator. L4: guarantor has not approved. L5: terms not signed.
 ('aaaaaaaa-0000-4000-8000-000000000002', 'admin@example.com', 'Ada Admin', 110000, 132000, 2, 'pending_admin', 'staff@example.com', true, true, 'Ada Admin', 0),
 ('aaaaaaaa-0000-4000-8000-000000000003', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_admin', 'admin@example.com', true, true, 'Ben Borrower', 0),
 ('aaaaaaaa-0000-4000-8000-000000000004', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_admin', 'staff@example.com', false, true, 'Ben Borrower', 0),
 ('aaaaaaaa-0000-4000-8000-000000000005', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_admin', 'staff@example.com', true, false, NULL, 0),
-- L6: the wallet credit is refused (empty lending account). L7: borrower without a wallet. L8: still with the guarantor.
 ('aaaaaaaa-0000-4000-8000-000000000006', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_admin', 'staff@example.com', true, true, 'Ben Borrower', 0),
 ('aaaaaaaa-0000-4000-8000-000000000007', 'nowallet@example.com', 'No Wallet', 110000, 132000, 2, 'pending_admin', 'staff@example.com', true, true, 'No Wallet', 0),
 ('aaaaaaaa-0000-4000-8000-000000000008', 'borrower@example.com', 'Ben Borrower', 110000, 132000, 2, 'pending_guarantor', 'staff@example.com', false, true, 'Ben Borrower', 0);
-- P1: an active loan being topped up, three installments left; the first is due within 7 days and is paid from the top-up.
INSERT INTO loans (id, employee_email, employee_name, loan_amount, total_repayable, duration_months, status, remaining_balance, guarantor_email, guarantor_approved, terms_accepted, terms_signature, admin_approved) VALUES
 ('bbbbbbbb-0000-4000-8000-000000000001', 'borrower@example.com', 'Ben Borrower', 110000, 120000, 3, 'active', 120000, 'staff@example.com', true, true, 'Ben Borrower', true),
 ('bbbbbbbb-0000-4000-8000-000000000002', 'borrower@example.com', 'Ben Borrower', 110000, 120000, 3, 'active', 120000, 'staff@example.com', true, true, 'Ben Borrower', true);
INSERT INTO loan_repayments (id, loan_id, installment_number, amount_due, due_date) VALUES
 ('cccccccc-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 1, 40000, (now() AT TIME ZONE 'Africa/Kampala')::date + 3),
 ('cccccccc-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 2, 40000, (now() AT TIME ZONE 'Africa/Kampala')::date + 33),
 ('cccccccc-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000001', 3, 40000, (now() AT TIME ZONE 'Africa/Kampala')::date + 63),
 ('cccccccc-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000002', 1, 40000, (now() AT TIME ZONE 'Africa/Kampala')::date - 2);
-- T1: top-up of P1: 200,000 new money, rolls 120,000 over; 10,000 fee and the 40,000 installment come off: 150,000 reaches the wallet.
-- T2: top-up of P2, whose installment has since fallen overdue.
INSERT INTO loans (id, employee_email, employee_name, loan_amount, original_loan_amount, total_repayable, duration_months, status, guarantor_email, guarantor_approved, terms_accepted, terms_signature, is_topup, parent_loan_id, topup_installment_deduction, topup_settled_installments, risk_cover_fee) VALUES
 ('aaaaaaaa-0000-4000-8000-000000000009', 'borrower@example.com', 'Ben Borrower', 320000, 200000, 384000, 2, 'pending_admin', 'staff@example.com', true, true, 'Ben Borrower', true, 'bbbbbbbb-0000-4000-8000-000000000001', 40000, '["cccccccc-0000-4000-8000-000000000001"]', 9999),
 ('aaaaaaaa-0000-4000-8000-000000000010', 'borrower@example.com', 'Ben Borrower', 320000, 200000, 384000, 2, 'pending_admin', 'staff@example.com', true, true, 'Ben Borrower', true, 'bbbbbbbb-0000-4000-8000-000000000002', 0, '[]', 0);

CREATE FUNCTION pg_temp.expect(label text, got jsonb, want jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT (got @> want) THEN RAISE EXCEPTION 'FAILED %: got % wanted %', label, got, want; END IF; RAISE NOTICE 'ok  %', label; END $$;
CREATE FUNCTION pg_temp.expect_raise(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q; EXCEPTION WHEN others THEN RAISE NOTICE 'ok  % (%)', label, SQLERRM; RETURN; END; RAISE EXCEPTION 'FAILED %: no refusal', label; END $$;
-- Approve loan n as shown: p_disbursed, and two equal installments adding up to p_total (one month and two months out).
CREATE FUNCTION pg_temp.approve(n text, p_disbursed numeric, p_total numeric DEFAULT 132000) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.approve_loan_and_disburse(('aaaaaaaa-0000-4000-8000-0000000000' || n)::uuid, NULL, t, t + 60, t + 30, p_disbursed,
    jsonb_build_array(jsonb_build_object('installment_number', 1, 'amount_due', p_total / 2, 'due_date', t + 30), jsonb_build_object('installment_number', 2, 'amount_due', p_total / 2, 'due_date', t + 60)))
  FROM (SELECT (now() AT TIME ZONE 'Africa/Kampala')::date AS t) d $$;
CREATE FUNCTION pg_temp.saved() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object(
  'active', (SELECT count(*) FROM loans WHERE id::text LIKE 'aaaaaaaa%' AND status = 'active'),
  'installments', (SELECT count(*) FROM loan_repayments r JOIN loans l ON l.id = r.loan_id WHERE l.id::text LIKE 'aaaaaaaa%'),
  'credits', (SELECT count(*) FROM ledger_entries), 'credited', (SELECT coalesce(sum(amount), 0) FROM ledger_entries)) $$;

-- Not signed in, and ordinary staff.
SET ROLE anon;
SELECT pg_temp.expect_raise('a caller who is not signed in cannot run it', $$SELECT pg_temp.approve('01', 95000)$$);
RESET ROLE; SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', :'staff', false);
SELECT pg_temp.expect('ordinary staff are refused', pg_temp.approve('01', 95000), '{"ok":false,"code":"not_admin"}');

-- An administrator.
SELECT set_config('request.jwt.claim.sub', :'admin', false);
SELECT pg_temp.expect('own loan is refused', pg_temp.approve('02', 100000), '{"ok":false,"code":"own_loan"}');
SELECT pg_temp.expect('a loan the administrator guarantees is refused', pg_temp.approve('03', 100000), '{"ok":false,"code":"guaranteed"}');
SELECT pg_temp.expect_raise('guarantor has not approved', $$SELECT pg_temp.approve('04', 100000)$$);
SELECT pg_temp.expect_raise('terms not signed', $$SELECT pg_temp.approve('05', 100000)$$);
SELECT pg_temp.expect('a loan still with the guarantor is not waiting', pg_temp.approve('08', 100000), '{"ok":false,"code":"not_waiting"}');
SELECT pg_temp.expect('an amount other than the one worked out here is refused', pg_temp.approve('01', 100000), '{"ok":false,"code":"amount_changed","disbursed":95000}');
SELECT pg_temp.expect('installments that do not cover the loan are refused', pg_temp.approve('01', 95000, 120000), '{"ok":false,"code":"bad_schedule"}');
SELECT pg_temp.expect('installments above the loan are refused', pg_temp.approve('01', 95000, 140000), '{"ok":false,"code":"bad_schedule"}');
SELECT pg_temp.expect('a loan that changed since it was opened is refused', public.approve_loan_and_disburse('aaaaaaaa-0000-4000-8000-000000000001', now() - interval '1 day', current_date, current_date + 60, current_date + 30, 95000, '[]'), '{"ok":false,"code":"changed"}');
SELECT pg_temp.expect('a borrower without a wallet is refused', pg_temp.approve('07', 100000), '{"ok":false,"code":"no_wallet"}');
SELECT pg_temp.expect_raise('a refused wallet credit stops the approval', $$SELECT pg_temp.approve('06', 100000)$$);
SELECT pg_temp.expect('a top-up whose loan fell overdue is refused', pg_temp.approve('10', 190000, 384000), '{"ok":false,"code":"topup_overdue"}');
SELECT pg_temp.expect('nothing was saved by any refusal', pg_temp.saved(), '{"active":0,"installments":0,"credits":0}');

-- The approval.
SELECT pg_temp.expect('approval pays 95,000 (110,000 less 10,000 fee and 5,000 risk cover)', pg_temp.approve('01', 95000), '{"ok":true,"disbursed":95000,"installments":2}');
SELECT pg_temp.expect('loan is active with its installments and one wallet credit', pg_temp.saved(), '{"active":1,"installments":2,"credits":1,"credited":95000}');
SELECT pg_temp.expect('the loan records who approved and what was paid', (SELECT to_jsonb(l) FROM loans l WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'), '{"status":"active","admin_approved":true,"admin_approved_by":"admin@example.com","disbursed_amount":95000}');
SELECT pg_temp.expect('the credit carries the fees for the treasury', (SELECT to_jsonb(e) FROM ledger_entries e WHERE reference = 'LOAN-DISBURSE-aaaaaaaa-0000-4000-8000-000000000001'), ('{"entry_type":"DEPOSIT","amount":95000,"user_id":"' || :'borrower' || '","metadata":{"source":"loan_disbursement","evaluation_fee":10000,"risk_cover_fee":5000}}')::jsonb);
SELECT pg_temp.expect('approving it again is refused', pg_temp.approve('01', 95000), '{"ok":false,"code":"not_waiting"}');
SELECT pg_temp.expect('and pays nothing more', pg_temp.saved(), '{"active":1,"installments":2,"credits":1,"credited":95000}');

-- A top-up.
SELECT pg_temp.expect('top-up pays 150,000 (200,000 less 10,000 fee and the 40,000 installment; no risk cover)', pg_temp.approve('09', 150000, 384000), '{"ok":true,"disbursed":150000,"settled":1}');
SELECT pg_temp.expect('the loan topped up is closed', (SELECT to_jsonb(l) FROM loans l WHERE id = 'bbbbbbbb-0000-4000-8000-000000000001'), '{"status":"topped_up","remaining_balance":0}');
-- Installments of the closed loan that were not yet due stay on record, as after a website top-up; only active loans are ever deducted.
SELECT pg_temp.expect('its due installment is paid from the top-up', (SELECT jsonb_build_object('rows', count(*), 'paid', count(*) FILTER (WHERE status = 'paid' AND deducted_from = 'topup' AND amount_paid = 40000)) FROM loan_repayments WHERE loan_id = 'bbbbbbbb-0000-4000-8000-000000000001'), '{"rows":3,"paid":1}');
SELECT pg_temp.expect('the top-up credit names the loan it replaced', (SELECT metadata FROM ledger_entries WHERE reference = 'LOAN-DISBURSE-aaaaaaaa-0000-4000-8000-000000000009'), '{"source":"loan_topup_disbursement","risk_cover_fee":0,"additional_amount":150000,"rolled_over_balance":170000,"parent_loan_id":"bbbbbbbb-0000-4000-8000-000000000001"}');
RESET ROLE;
SELECT 'ALL PRACTICE CHECKS PASSED';
