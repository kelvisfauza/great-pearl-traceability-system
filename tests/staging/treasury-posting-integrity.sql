-- Run only against a fresh disposable staging database, never production.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE TYPE public.treasury_direction AS ENUM('credit','debit');
CREATE TYPE public.treasury_channel AS ENUM('yo_payments','cash','bank','internal','other');
CREATE TYPE public.treasury_category AS ENUM('withdrawal','deposit','transfer','provider_payout','meal_plan','topup','reconciliation','adjustment','refund','fee');

CREATE TABLE public.employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid,email text,name text);
CREATE TABLE public.ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,entry_type text,amount numeric,reference text,source_category text,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE public.treasury_accounts(code text PRIMARY KEY,name text,kind text,balance numeric DEFAULT 0,is_active boolean DEFAULT true,allow_negative boolean DEFAULT false);
CREATE TABLE public.treasury_account_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_code text,direction text,amount numeric,balance_after numeric,counter_account text,reference text,ledger_entry_id uuid,related_user_email text,related_user_name text,description text,performed_by text,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now());
CREATE TABLE public.treasury_pool_balance(id integer PRIMARY KEY,yo_balance numeric DEFAULT 0,cash_balance numeric DEFAULT 0,bank_balance numeric DEFAULT 0,current_balance numeric DEFAULT 0,updated_at timestamptz DEFAULT now());
CREATE TABLE public.treasury_pool_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),direction public.treasury_direction,amount numeric,channel public.treasury_channel,category public.treasury_category,reference text,related_user_email text,related_user_name text,description text,performed_by text,balance_after numeric,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now());
CREATE TABLE public.treasury_momo_deposits(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reference text UNIQUE,provider text,phone text,amount numeric,account_code text,note text,initiated_by text,status text,posted boolean DEFAULT false,error_message text,completed_at timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE public.loans(id uuid PRIMARY KEY,loan_amount numeric,total_repayable numeric);

CREATE FUNCTION public.treasury_overdraft_portion(p_user_id text,p_amount numeric,p_exclude_self boolean DEFAULT false) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT 0::numeric $$;
CREATE FUNCTION public.treasury_account_post(p_account text,p_direction text,p_amount numeric,p_counter text DEFAULT NULL,p_reference text DEFAULT NULL,p_ledger_id uuid DEFAULT NULL,p_email text DEFAULT NULL,p_name text DEFAULT NULL,p_description text DEFAULT NULL,p_performed_by text DEFAULT 'system',p_metadata jsonb DEFAULT '{}'::jsonb) RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE v_new numeric;
BEGIN
  UPDATE public.treasury_accounts SET balance=balance+CASE WHEN p_direction='credit' THEN p_amount ELSE -p_amount END WHERE code=p_account RETURNING balance INTO v_new;
  INSERT INTO public.treasury_account_entries(account_code,direction,amount,balance_after,counter_account,reference,ledger_entry_id,related_user_email,related_user_name,description,performed_by,metadata)
  VALUES(p_account,p_direction,p_amount,v_new,p_counter,p_reference,p_ledger_id,p_email,p_name,p_description,p_performed_by,p_metadata);
  RETURN v_new;
END $$;
CREATE FUNCTION public.record_treasury_entry(p_direction public.treasury_direction,p_amount numeric,p_channel public.treasury_channel,p_category public.treasury_category,p_reference text,p_related_user_email text,p_related_user_name text,p_description text,p_performed_by text,p_metadata jsonb) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_delta numeric:=CASE WHEN p_direction='credit' THEN p_amount ELSE -p_amount END; v_balance numeric; v_id uuid;
BEGIN
  IF p_channel='internal' THEN SELECT current_balance INTO v_balance FROM public.treasury_pool_balance WHERE id=1;
  ELSE
    UPDATE public.treasury_pool_balance SET yo_balance=yo_balance+v_delta,current_balance=current_balance+v_delta,updated_at=now() WHERE id=1 RETURNING current_balance INTO v_balance;
  END IF;
  INSERT INTO public.treasury_pool_entries(direction,amount,channel,category,reference,related_user_email,related_user_name,description,performed_by,balance_after,metadata)
  VALUES(p_direction,p_amount,p_channel,p_category,p_reference,p_related_user_email,p_related_user_name,p_description,p_performed_by,v_balance,p_metadata) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

\ir ../../supabase/migrations/20261215070145_8de11cc2-ba52-4007-b626-31ecb78d7c33.sql

CREATE TRIGGER check_accounts BEFORE INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.trg_treasury_accounts_check();
CREATE TRIGGER post_accounts AFTER INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.trg_treasury_accounts_post();
CREATE TRIGGER post_pool AFTER INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.trg_ledger_to_treasury();

INSERT INTO public.treasury_accounts(code,name,kind,balance,allow_negative) VALUES
  ('operations','Operations','fund',100000,false),('user_wallets','User Wallets','liability',10000,true),('fees_income','Fees','income',2200,false),('general','General','fund',10000,false);
INSERT INTO public.treasury_pool_balance(id,yo_balance,current_balance) VALUES(1,500000,500000);
INSERT INTO public.employees(auth_user_id,email,name) VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','lunch@example.test','Synthetic Lunch');

-- Existing Operations funding is required before the wallet credit.
INSERT INTO public.treasury_account_entries(account_code,direction,amount,counter_account,reference,description)
VALUES('operations','debit',3000,'external','LUNCH-11111111-1111-1111-1111-111111111111','Synthetic Operations reservation');
UPDATE public.treasury_accounts SET balance=balance-3000 WHERE code='operations';
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','DEPOSIT',3000,'LUNCH-WALLET-11111111-1111-1111-1111-111111111111','ALLOWANCE',
   '{"type":"lunch_allowance_wallet","subtype":"lunch_allowance_wallet","treasury_account":"operations","lunch_allowance_item_id":"11111111-1111-1111-1111-111111111111","description":"Synthetic lunch wallet credit"}');

DO $$
BEGIN
  IF (SELECT balance FROM public.treasury_accounts WHERE code='operations')<>97000 THEN RAISE EXCEPTION 'Lunch wallet credit duplicated Operations funding'; END IF;
  IF (SELECT balance FROM public.treasury_accounts WHERE code='user_wallets')<>13000 THEN RAISE EXCEPTION 'Lunch wallet liability was not added'; END IF;
  IF (SELECT yo_balance FROM public.treasury_pool_balance WHERE id=1)<>500000 THEN RAISE EXCEPTION 'Internal lunch credit changed external Yo balance'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.treasury_pool_entries WHERE reference='LUNCH-WALLET-11111111-1111-1111-1111-111111111111' AND channel='internal' AND category='adjustment') THEN RAISE EXCEPTION 'Lunch journal was not internal'; END IF;
END $$;

DO $$
DECLARE v_blocked boolean:=false;
BEGIN
  BEGIN
    INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) VALUES
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','DEPOSIT',3000,'LUNCH-WALLET-UNFUNDED','ALLOWANCE','{"subtype":"lunch_allowance_wallet","lunch_allowance_item_id":"unfunded"}');
  EXCEPTION WHEN OTHERS THEN v_blocked:=true; END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'Unfunded lunch wallet credit was allowed'; END IF;
  IF EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference='LUNCH-WALLET-UNFUNDED') THEN RAISE EXCEPTION 'Failed lunch credit was partially saved'; END IF;
END $$;

INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','DEPOSIT',2200,'AWO-TEST-FEE-REV','REFUND','{"type":"withdrawal_fee_refund","description":"Synthetic failed withdrawal fee refund"}');
DO $$
BEGIN
  IF (SELECT balance FROM public.treasury_accounts WHERE code='fees_income')<>0 THEN RAISE EXCEPTION 'Fee income was not reversed'; END IF;
  IF (SELECT balance FROM public.treasury_accounts WHERE code='user_wallets')<>15200 THEN RAISE EXCEPTION 'Fee refund did not restore wallet liability'; END IF;
  IF (SELECT yo_balance FROM public.treasury_pool_balance WHERE id=1)<>500000 THEN RAISE EXCEPTION 'Internal fee refund changed Yo'; END IF;
END $$;

INSERT INTO public.treasury_momo_deposits(reference,provider,phone,amount,account_code,initiated_by,status) VALUES
  ('POOLDEP-SYNTHETIC','yo','256700000001',350000,'operations','admin@example.test','pending');
SELECT public.finalize_treasury_momo_deposit('POOLDEP-SYNTHETIC','completed',NULL);
SELECT public.finalize_treasury_momo_deposit('POOLDEP-SYNTHETIC','completed',NULL);
DO $$
BEGIN
  IF (SELECT provider_fee FROM public.treasury_momo_deposits WHERE reference='POOLDEP-SYNTHETIC')<>10500 OR (SELECT net_amount FROM public.treasury_momo_deposits WHERE reference='POOLDEP-SYNTHETIC')<>339500 THEN RAISE EXCEPTION 'Yo gross/net/fee not saved'; END IF;
  IF (SELECT balance FROM public.treasury_accounts WHERE code='operations')<>436500 THEN RAISE EXCEPTION 'Yo net Operations credit mismatch'; END IF;
  IF (SELECT yo_balance FROM public.treasury_pool_balance WHERE id=1)<>839500 THEN RAISE EXCEPTION 'Yo net pool credit mismatch'; END IF;
  IF (SELECT count(*) FROM public.treasury_account_entries WHERE reference LIKE 'POOLDEP-SYNTHETIC%')<>2 THEN RAISE EXCEPTION 'Deposit replay duplicated Treasury entries'; END IF;
END $$;

SELECT 'PASS: funded lunch wallet allocation, no duplicate Operations draw, internal fee reversal, Yo gross/net fee and replay protection' AS result;
