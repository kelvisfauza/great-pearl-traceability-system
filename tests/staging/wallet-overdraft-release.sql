-- Run only against a fresh disposable staging database, never production.
-- Usage: psql -v secure_fn=<file holding the current secure_wallet_withdrawal definition> -f this-file
\set ON_ERROR_STOP on
CREATE TABLE public.employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid,email text UNIQUE,name text,wallet_locked_amount numeric DEFAULT 0);
CREATE TABLE public.ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,entry_type text,amount numeric,reference text,source_category text,metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now());
CREATE TABLE public.overdraft_accounts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,status text,frozen boolean DEFAULT false,approved_limit numeric,outstanding_balance numeric DEFAULT 0);

CREATE FUNCTION public.withdrawal_service_charge(p_amount numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_amount<500 THEN 0 WHEN p_amount<=60000 THEN 1600 ELSE 2200 END;
$$;
CREATE FUNCTION public.get_effective_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT COALESCE(sum(amount),0) FROM public.ledger_entries WHERE user_id=p_user_id;
$$;
-- Same lock rule as production: the lock only applies while the wallet is positive.
CREATE FUNCTION public.get_spendable_wallet_balance(p_user_id text) RETURNS numeric LANGUAGE plpgsql STABLE AS $$
DECLARE v_eff numeric; v_locked numeric:=0;
BEGIN
  v_eff:=public.get_effective_wallet_balance(p_user_id);
  SELECT COALESCE(wallet_locked_amount,0) INTO v_locked FROM public.employees WHERE auth_user_id::text=p_user_id LIMIT 1;
  IF v_eff>0 AND v_locked>0 THEN RETURN GREATEST(v_eff-v_locked,0); END IF;
  RETURN v_eff;
END $$;
CREATE FUNCTION public.get_user_balance_safe(user_email text) RETURNS TABLE(email text,name text,auth_user_id uuid,wallet_balance numeric,pending_withdrawals numeric,available_balance numeric) LANGUAGE plpgsql AS $$
DECLARE v_balance numeric;
BEGIN
  SELECT public.get_effective_wallet_balance(e.auth_user_id::text) INTO v_balance FROM public.employees e WHERE e.email=user_email;
  RETURN QUERY SELECT user_email,e.name,e.auth_user_id,v_balance,0::numeric,GREATEST(0,v_balance) FROM public.employees e WHERE e.email=user_email;
END $$;
CREATE FUNCTION public.fee_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entry_type='WITHDRAWAL' THEN
    INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category)
    VALUES(NEW.user_id,'FEE',-public.withdrawal_service_charge(-NEW.amount),NEW.reference||'-FEE','WITHDRAW_FEE');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fee_insert AFTER INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.fee_insert();

\i :secure_fn

INSERT INTO public.employees(auth_user_id,email,name,wallet_locked_amount) VALUES
  ('a0000000-0000-0000-0000-000000000001','overdraft@example.test','Overdraft staff',0),
  ('a0000000-0000-0000-0000-000000000002','plain@example.test','No overdraft',0),
  ('a0000000-0000-0000-0000-000000000003','locked@example.test','Locked with overdraft',176984),
  ('a0000000-0000-0000-0000-000000000004','partlock@example.test','Partly locked',20000),
  ('a0000000-0000-0000-0000-000000000005','frozen@example.test','Frozen overdraft',0),
  ('a0000000-0000-0000-0000-000000000006','small@example.test','Small overdraft',0);
INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category) VALUES
  ('a0000000-0000-0000-0000-000000000001','DEPOSIT',10000,'O1','DEPOSIT'),
  ('a0000000-0000-0000-0000-000000000002','DEPOSIT',10000,'O2','DEPOSIT'),
  ('a0000000-0000-0000-0000-000000000003','DEPOSIT',23515,'O3','DEPOSIT'),
  ('a0000000-0000-0000-0000-000000000004','DEPOSIT',50000,'O4','DEPOSIT'),
  ('a0000000-0000-0000-0000-000000000005','DEPOSIT',10000,'O5','DEPOSIT');
INSERT INTO public.overdraft_accounts(user_id,status,frozen,approved_limit,outstanding_balance) VALUES
  ('a0000000-0000-0000-0000-000000000001','active',false,250000,0),
  ('a0000000-0000-0000-0000-000000000003','active',false,225000,0),
  ('a0000000-0000-0000-0000-000000000005','active',true,250000,0),
  ('a0000000-0000-0000-0000-000000000006','active',false,20000,0);

DO $$
DECLARE v jsonb; v_msg text;
BEGIN
  -- Approved overdraft room pays a withdrawal the wallet alone cannot cover.
  v:=public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000001',15000,'gosente','AR-OD','WD-OD','finance@example.test','test');
  IF NOT (v->>'ok')::boolean OR public.get_effective_wallet_balance('a0000000-0000-0000-0000-000000000001')<>-6600 THEN
    RAISE EXCEPTION 'Overdraft-funded release was not secured exactly';
  END IF;

  -- No overdraft: still blocked before anything is sent.
  BEGIN v_msg:=NULL; PERFORM public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000002',15000,'gosente','AR-P','WD-P','f','t');
  EXCEPTION WHEN OTHERS THEN v_msg:=SQLERRM; END;
  IF v_msg IS NULL OR v_msg NOT LIKE 'INSUFFICIENT_WALLET_FUNDS%' THEN RAISE EXCEPTION 'Uncovered withdrawal was not blocked'; END IF;

  -- Locked wallet: overdraft may not be used to take the locked money out.
  BEGIN v_msg:=NULL; PERFORM public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000003',21000,'gosente','AR-L','WD-L','f','t');
  EXCEPTION WHEN OTHERS THEN v_msg:=SQLERRM; END;
  IF v_msg IS NULL OR v_msg NOT LIKE '%is locked%' THEN RAISE EXCEPTION 'Locked wallet was released: %',v_msg; END IF;
  IF public.get_effective_wallet_balance('a0000000-0000-0000-0000-000000000003')<>23515 THEN RAISE EXCEPTION 'Locked wallet was debited'; END IF;

  -- The unlocked part of a wallet is still payable.
  v:=public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000004',21000,'gosente','AR-U','WD-U','f','t');
  IF public.get_effective_wallet_balance('a0000000-0000-0000-0000-000000000004')<>27400 THEN RAISE EXCEPTION 'Unlocked part was not paid exactly'; END IF;

  -- Frozen overdraft gives no room.
  BEGIN v_msg:=NULL; PERFORM public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000005',15000,'gosente','AR-F','WD-F','f','t');
  EXCEPTION WHEN OTHERS THEN v_msg:=SQLERRM; END;
  IF v_msg IS NULL THEN RAISE EXCEPTION 'Frozen overdraft was used'; END IF;

  -- Overdraft room is capped at the approved limit.
  BEGIN v_msg:=NULL; PERFORM public.secure_wallet_withdrawal('a0000000-0000-0000-0000-000000000006',20000,'gosente','AR-S','WD-S','f','t');
  EXCEPTION WHEN OTHERS THEN v_msg:=SQLERRM; END;
  IF v_msg IS NULL THEN RAISE EXCEPTION 'Withdrawal above the overdraft limit was released'; END IF;
END $$;

SELECT 'PASS: overdraft room counted, limit and freeze respected, locked wallet money kept, unlocked part payable' AS result;
