ALTER TABLE public.treasury_momo_deposits
  ADD COLUMN IF NOT EXISTS provider_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric;

CREATE OR REPLACE FUNCTION public.treasury_resolve_account(p_source text,p_meta_type text,p_entry_type text,p_amount numeric)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE s text:=UPPER(COALESCE(p_source,'')); t text:=LOWER(COALESCE(p_meta_type,'')); e text:=UPPER(COALESCE(p_entry_type,''));
BEGIN
  IF p_amount>0 AND t LIKE '%fee_refund%' THEN RETURN 'fees_income'; END IF;
  IF t IN ('internal_transfer_credit','transfer_in_internal','reversal_mirror','wallet_transfer','wallet_transfer_out','wallet_transfer_in','wallet_transfer_reversal','transfer_reversal')
     OR s IN ('TRANSFER','TRANSFER_IN','TRANSFER_OUT','INTERNAL_TRANSFER','WALLET_TRANSFER','REVERSAL','REFUND') THEN RETURN NULL; END IF;
  IF p_amount>0 THEN
    IF t LIKE '%withdrawal_refund%' OR t LIKE '%withdraw_refund%' THEN RETURN NULL; END IF;
    IF t='absence_appeal_refund' THEN RETURN 'general'; END IF;
    IF t LIKE 'investment_%' OR s='INVEST_MATURITY' THEN RETURN 'invest_earn'; END IF;
    IF s IN ('SYSTEM_AWARD','LOYALTY','SELF_AWARD','MEETING_BONUS') OR e IN ('LOYALTY_REWARD','HOST_MEETING_BONUS','MEETING_ATTENDANCE_BONUS') THEN RETURN 'loyalty_fund'; END IF;
    IF s IN ('LOAN_DISBURSEMENT','LOAN_TOPUP_DISBURSEMENT','LOAN','OVERDRAFT_DRAW') OR e='LOAN_DISBURSEMENT' THEN RETURN 'loans_overdrafts'; END IF;
    IF s IN ('EXPENSE_CREDIT','EXPENSE','MEAL','PROVIDER','BUDGET_ALLOCATION','BUDGET_WITHDRAWAL','BUDGET_TRANSFER') OR t LIKE '%meal%' OR t LIKE '%provider%' OR t LIKE '%expense%' THEN RETURN 'operations'; END IF;
    IF s IN ('SALARY','BONUS','OVERTIME','OVERTIME_AWARD','ALLOWANCE','PER_DIEM','SALARY_ADVANCE','ADMIN_ADJUSTMENT','MANUAL_ADJUSTMENT') OR e IN ('MONTHLY_SALARY','BONUS','ADJUSTMENT') THEN RETURN 'general'; END IF;
    IF s IN ('SELF_DEPOSIT','TOPUP','DEPOSIT','BANK_DEPOSIT','MOMO_DEPOSIT','COLLECTION','MILLING_COLLECTION','EXTERNAL_DEPOSIT','CUSTOMER_PAYMENT')
       OR t LIKE '%deposit%' OR t LIKE '%topup%' OR t LIKE '%top_up%' OR t LIKE '%collection%' THEN RETURN NULL; END IF;
    RETURN 'general';
  ELSE
    IF t='salary_advance_recovery' THEN RETURN 'general'; END IF;
    IF t IN ('investment_lock','auto_salary_investment') OR s='INVESTMENT' THEN RETURN 'invest_earn'; END IF;
    IF s IN ('LOAN_INTEREST','OVERDRAFT_INTEREST','OVERDRAFT_FEE','OVERDRAFT_PENALTY','LOAN_PENALTY','STATEMENT_FEE') THEN RETURN 'profits'; END IF;
    IF s IN ('WITHDRAW_FEE','GOSENTE_FEE','FEE') OR t LIKE '%service_fee%' THEN RETURN 'fees_income'; END IF;
    IF s IN ('LOAN_REPAYMENT','OVERDRAFT_REPAY','OVERDRAFT_RECOVERY','SALARY_ADVANCE_REPAYMENT','SALARY_ADVANCE') OR e IN ('LOAN_REPAYMENT','LOAN_RECOVERY','ADVANCE_RECOVERY') THEN RETURN 'loans_overdrafts'; END IF;
    IF s IN ('SYSTEM_DEDUCTION','PENALTY','ADMIN_ADJUSTMENT','MANUAL_ADJUSTMENT') THEN RETURN 'general'; END IF;
    RETURN NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.trg_treasury_accounts_check() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_acc text; v_amt numeric; v_bal numeric; v_name text; v_allow boolean;
  v_principal numeric; v_interest numeric; v_pbal numeric; v_od numeric; v_src text;
BEGIN
  v_amt:=ABS(COALESCE(NEW.amount,0));
  IF v_amt=0 THEN RETURN NEW; END IF;
  IF COALESCE((NEW.metadata->>'bypass_treasury_accounts')::boolean,false) THEN RETURN NEW; END IF;
  IF NEW.amount>0 AND NEW.metadata->>'subtype'='lunch_allowance_wallet' THEN RETURN NEW; END IF;
  IF NEW.amount<0 THEN
    v_src:=UPPER(COALESCE(NEW.source_category,''));
    IF v_src IN ('OVERDRAFT_INTEREST','OVERDRAFT_FEE','OVERDRAFT_PENALTY') THEN RETURN NEW; END IF;
    v_od:=public.treasury_overdraft_portion(NEW.user_id::text,NEW.amount,false);
    IF v_od>0 THEN
      SELECT balance,name INTO v_bal,v_name FROM public.treasury_accounts WHERE code='loans_overdrafts';
      IF v_bal<v_od THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT: % has only UGX % but this overdraft needs UGX %. Ask the Super Admin to fund the % first.',v_name,to_char(v_bal,'FM999,999,999,990'),to_char(v_od,'FM999,999,999,990'),v_name USING ERRCODE='P0001',HINT='loans_overdrafts'; END IF;
    END IF;
    RETURN NEW;
  END IF;
  v_acc:=public.treasury_resolve_account(NEW.source_category,NEW.metadata->>'type',NEW.entry_type::text,NEW.amount);
  IF v_acc IS NULL THEN RETURN NEW; END IF;
  IF v_acc='invest_earn' THEN
    v_principal:=LEAST(v_amt,COALESCE((NEW.metadata->>'principal')::numeric,v_amt));
    v_interest:=GREATEST(v_amt-v_principal,0);
    SELECT balance,name INTO v_bal,v_name FROM public.treasury_accounts WHERE code='invest_earn';
    IF v_bal<v_principal THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT: % has only UGX % but this payout needs UGX %. Super Admin must fund it first.',v_name,to_char(v_bal,'FM999,999,999,990'),to_char(v_principal,'FM999,999,999,990') USING ERRCODE='P0001',HINT='invest_earn'; END IF;
    IF v_interest>0 THEN
      SELECT balance INTO v_pbal FROM public.treasury_accounts WHERE code='profits';
      IF v_pbal<v_interest THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT: Profits account has only UGX % but UGX % interest is due. Super Admin must fund Profits first.',to_char(v_pbal,'FM999,999,999,990'),to_char(v_interest,'FM999,999,999,990') USING ERRCODE='P0001',HINT='profits'; END IF;
    END IF;
    RETURN NEW;
  END IF;
  SELECT balance,name,allow_negative INTO v_bal,v_name,v_allow FROM public.treasury_accounts WHERE code=v_acc;
  IF NOT v_allow AND v_bal<v_amt THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT: % has only UGX % but this credit needs UGX %. Ask the Super Admin to fund the % first.',v_name,to_char(v_bal,'FM999,999,999,990'),to_char(v_amt,'FM999,999,999,990'),v_name USING ERRCODE='P0001',HINT=v_acc; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trg_treasury_accounts_post() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_acc text; v_amt numeric; v_email text; v_name text; v_desc text; v_by text; v_uid uuid;
  v_principal numeric; v_interest numeric; v_meta jsonb; v_od numeric; v_wallet numeric; v_src text; v_lo_bal numeric;
  v_loan_id uuid; v_paid_before numeric; v_total numeric; v_loan_principal numeric;
  v_principal_before numeric; v_principal_after numeric; v_split boolean:=false;
BEGIN
  v_amt:=ABS(COALESCE(NEW.amount,0));
  IF v_amt=0 THEN RETURN NEW; END IF;
  IF COALESCE((NEW.metadata->>'bypass_treasury_accounts')::boolean,false) THEN RETURN NEW; END IF;
  v_desc:=COALESCE(NEW.metadata->>'description',NEW.entry_type::text);
  v_by:=COALESCE(NEW.metadata->>'initiated_by',NEW.metadata->>'admin_email','system');
  BEGIN v_uid:=NEW.user_id::uuid; EXCEPTION WHEN others THEN v_uid:=NULL; END;
  SELECT email,name INTO v_email,v_name FROM public.employees WHERE (v_uid IS NOT NULL AND auth_user_id=v_uid) OR email=NEW.user_id LIMIT 1;
  v_meta:=jsonb_build_object('ledger_entry_id',NEW.id,'source',NEW.source_category,'meta_type',NEW.metadata->>'type','auto',true);
  v_acc:=public.treasury_resolve_account(NEW.source_category,NEW.metadata->>'type',NEW.entry_type::text,NEW.amount);
  v_src:=UPPER(COALESCE(NEW.source_category,''));
  v_od:=public.treasury_overdraft_portion(NEW.user_id::text,NEW.amount,true);
  v_wallet:=v_amt-v_od;

  IF NEW.amount>0 AND NEW.metadata->>'subtype'='lunch_allowance_wallet' THEN
    IF NOT EXISTS(SELECT 1 FROM public.treasury_account_entries e WHERE e.reference='LUNCH-'||(NEW.metadata->>'lunch_allowance_item_id') AND e.account_code='operations' AND e.direction='debit' AND e.amount=v_amt) THEN
      RAISE EXCEPTION 'Lunch wallet credit requires its saved Operations funding first';
    END IF;
    IF v_od>0 THEN PERFORM public.treasury_account_post('loans_overdrafts','credit',v_od,'operations',NEW.reference,NEW.id,v_email,v_name,'Overdraft recovered — '||v_desc,v_by,v_meta||jsonb_build_object('overdraft_recovery',true)); END IF;
    IF v_wallet>0 THEN PERFORM public.treasury_account_post('user_wallets','credit',v_wallet,'operations',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta); END IF;
    RETURN NEW;
  END IF;

  IF NEW.amount>0 THEN
    IF v_od>0 THEN PERFORM public.treasury_account_post('loans_overdrafts','credit',v_od,COALESCE(v_acc,'external'),NEW.reference,NEW.id,v_email,v_name,'Overdraft recovered — '||v_desc,v_by,v_meta||jsonb_build_object('overdraft_recovery',true)); END IF;
    IF v_wallet>0 THEN PERFORM public.treasury_account_post('user_wallets','credit',v_wallet,COALESCE(v_acc,'external'),NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta); END IF;
    IF v_acc='invest_earn' THEN
      v_principal:=LEAST(v_amt,COALESCE((NEW.metadata->>'principal')::numeric,v_amt)); v_interest:=GREATEST(v_amt-v_principal,0);
      PERFORM public.treasury_account_post('invest_earn','debit',v_principal,'user_wallets',NEW.reference,NEW.id,v_email,v_name,'Investment principal returned — '||v_desc,v_by,v_meta);
      IF v_interest>0 THEN PERFORM public.treasury_account_post('profits','debit',v_interest,'user_wallets',NEW.reference,NEW.id,v_email,v_name,'Investment interest paid — '||v_desc,v_by,v_meta); END IF;
    ELSIF v_acc IS NOT NULL THEN PERFORM public.treasury_account_post(v_acc,'debit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta); END IF;
  ELSE
    IF v_wallet>0 THEN PERFORM public.treasury_account_post('user_wallets','debit',v_wallet,COALESCE(v_acc,'external'),NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta); END IF;
    IF v_od>0 THEN
      SELECT balance INTO v_lo_bal FROM public.treasury_accounts WHERE code='loans_overdrafts';
      IF v_src IN ('OVERDRAFT_INTEREST','OVERDRAFT_FEE','OVERDRAFT_PENALTY') AND v_lo_bal<v_od THEN
        PERFORM public.treasury_account_post('user_wallets','debit',v_od,COALESCE(v_acc,'external'),NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta||jsonb_build_object('overdraft_fallback',true));
      ELSE PERFORM public.treasury_account_post('loans_overdrafts','debit',v_od,COALESCE(v_acc,'external'),NEW.reference,NEW.id,v_email,v_name,'Overdraft funding — '||v_desc,v_by,v_meta||jsonb_build_object('overdraft_draw',true)); END IF;
    END IF;
    IF v_acc IS NOT NULL THEN
      IF v_src='LOAN_REPAYMENT' AND COALESCE(NEW.metadata->>'loan_id','')~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        v_loan_id:=(NEW.metadata->>'loan_id')::uuid;
        SELECT loan_amount,total_repayable INTO v_loan_principal,v_total FROM public.loans WHERE id=v_loan_id;
        IF FOUND THEN
          v_paid_before:=COALESCE(NULLIF(NEW.metadata->>'paid_before','')::numeric,0);
          IF NEW.metadata->>'paid_before' IS NULL THEN
            SELECT GREATEST(0,COALESCE(SUM(-le.amount),0)) INTO v_paid_before FROM public.ledger_entries le
            WHERE le.id<>NEW.id AND UPPER(COALESCE(le.source_category,''))='LOAN_REPAYMENT' AND le.metadata->>'loan_id'=NEW.metadata->>'loan_id';
          END IF;
          IF v_total>=v_loan_principal AND v_total>0 THEN
            v_principal_before:=ROUND(LEAST(v_paid_before,v_total)*v_loan_principal/v_total);
            IF COALESCE((NEW.metadata->>'close_loan')::boolean,false) THEN v_principal:=LEAST(v_amt,GREATEST(0,v_loan_principal-v_principal_before));
            ELSE v_principal_after:=ROUND(LEAST(v_paid_before+v_amt,v_total)*v_loan_principal/v_total); v_principal:=LEAST(v_amt,GREATEST(0,v_principal_after-v_principal_before)); END IF;
          ELSE v_principal:=LEAST(v_amt,GREATEST(0,v_loan_principal-v_paid_before)); END IF;
          v_interest:=v_amt-v_principal; v_split:=true;
        END IF;
      END IF;
      IF v_split THEN
        PERFORM public.treasury_account_post('loans_overdrafts','credit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta||jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'principal_portion',v_principal,'interest_portion',v_interest));
        IF v_principal>0 THEN
          PERFORM public.treasury_account_post('loans_overdrafts','debit',v_principal,'invest_earn',NEW.reference,NEW.id,v_email,v_name,'Loan principal returned to Invest & Earn',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_principal_repayment'));
          PERFORM public.treasury_account_post('invest_earn','credit',v_principal,'loans_overdrafts',NEW.reference,NEW.id,v_email,v_name,'Loan principal repaid',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_principal_repayment'));
        END IF;
        IF v_interest>0 THEN
          PERFORM public.treasury_account_post('loans_overdrafts','debit',v_interest,'profits',NEW.reference,NEW.id,v_email,v_name,'Loan interest moved to Profits',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_interest_repayment'));
          PERFORM public.treasury_account_post('profits','credit',v_interest,'loans_overdrafts',NEW.reference,NEW.id,v_email,v_name,'Loan interest earned',v_by,jsonb_build_object('loan_id',v_loan_id,'type','loan_interest_repayment'));
        END IF;
      ELSE PERFORM public.treasury_account_post(v_acc,'credit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta); END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trg_ledger_to_treasury() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_email text; v_name text; v_source text; v_desc text;
  v_channel public.treasury_channel:='yo_payments'; v_category public.treasury_category; v_amount numeric; v_meta_type text;
  v_direction public.treasury_direction; v_uid uuid; v_internal boolean:=false;
BEGIN
  IF NEW.metadata->>'type'='christmas_wallet_gift' THEN RETURN NEW; END IF;
  v_source:=UPPER(COALESCE(NEW.source_category,NEW.metadata->>'source',''));
  v_desc:=COALESCE(NEW.metadata->>'description',NEW.entry_type::text);
  v_meta_type:=COALESCE(NEW.metadata->>'type','');
  v_amount:=ABS(COALESCE(NEW.amount,0));
  IF v_amount=0 THEN RETURN NEW; END IF;
  IF v_meta_type IN ('internal_transfer_credit','transfer_in_internal','reversal_mirror') THEN RETURN NEW; END IF;
  IF NEW.metadata->>'provider'='gosente' AND v_source IN ('WITHDRAWAL','WITHDRAW_FEE') AND (NEW.reference LIKE 'WD-APPROVAL-%' OR NEW.reference LIKE 'FIN-WD-%') THEN RETURN NEW; END IF;
  IF NEW.amount>0 THEN v_direction:='credit'; ELSE v_direction:='debit'; END IF;
  BEGIN v_uid:=NEW.user_id::uuid; EXCEPTION WHEN others THEN v_uid:=NULL; END;
  IF v_uid IS NOT NULL THEN SELECT email,name INTO v_email,v_name FROM public.employees WHERE auth_user_id=v_uid LIMIT 1; END IF;
  IF v_direction='debit' AND v_source IN ('ADMIN_ADJUSTMENT','OVERDRAFT_DRAW') AND v_desc ILIKE 'Admin debit:%' OR (v_direction='debit' AND v_meta_type='salary_advance_recovery') THEN
    v_internal:=true; v_channel:='internal'; v_category:='adjustment';
  END IF;
  IF v_meta_type IN ('lunch_allowance_wallet','withdrawal_fee_refund') THEN
    v_internal:=true; v_channel:='internal'; v_category:='adjustment';
  END IF;
  IF NOT v_internal THEN
    IF v_meta_type IN ('admin_cash_withdrawal','cash_requisition','cash_payout') OR v_source='CASH' THEN v_channel:='cash';
    ELSIF v_source IN ('SELF_DEPOSIT','TOPUP') OR v_meta_type LIKE '%bank%' OR NEW.metadata->>'channel'='BANK_DEPOSIT' THEN v_channel:='bank';
    ELSE v_channel:='yo_payments'; END IF;
    IF v_source='SALARY' OR v_meta_type LIKE '%salary%' THEN v_category:=CASE WHEN v_direction='debit' THEN 'provider_payout' ELSE 'deposit' END;
    ELSIF v_source IN ('LOAN_DISBURSEMENT','LOAN_TOPUP_DISBURSEMENT') THEN v_category:='provider_payout';
    ELSIF v_source='LOAN_REPAYMENT' THEN v_category:='deposit';
    ELSIF v_source IN ('BONUS','OVERTIME','ALLOWANCE','PER_DIEM','SYSTEM_AWARD','LOYALTY','SELF_AWARD','EXPENSE_CREDIT','EXPENSE') THEN
      IF v_direction='credit' THEN v_direction:='debit'; END IF; v_category:='provider_payout';
    ELSIF v_source LIKE '%TRANSFER%' OR v_meta_type LIKE '%transfer%' THEN v_category:='transfer';
    ELSIF v_meta_type LIKE '%provider%' OR v_meta_type LIKE '%meal%' OR v_source LIKE '%PROVIDER%' THEN v_category:='provider_payout';
    ELSIF NEW.entry_type='DEPOSIT' OR v_direction='credit' THEN v_category:='deposit'; v_direction:='credit';
    ELSE v_category:='withdrawal'; END IF;
  END IF;
  PERFORM public.record_treasury_entry(v_direction,v_amount,v_channel,v_category,NEW.reference,v_email,v_name,
    v_desc||CASE WHEN v_internal AND v_meta_type='lunch_allowance_wallet' THEN ' (internal Operations to wallet)' WHEN v_internal AND v_meta_type='withdrawal_fee_refund' THEN ' (internal service-charge reversal)' WHEN v_internal THEN ' (internal to General Account)' ELSE '' END,
    COALESCE(NEW.metadata->>'initiated_by','system'),
    jsonb_build_object('ledger_entry_id',NEW.id,'source',v_source,'meta_type',CASE WHEN v_internal AND v_meta_type NOT IN ('lunch_allowance_wallet','withdrawal_fee_refund') THEN 'internal_admin_debit' ELSE v_meta_type END,'auto',true)
      ||CASE WHEN v_internal THEN jsonb_build_object('destination_account',CASE WHEN v_meta_type='lunch_allowance_wallet' THEN 'user_wallets' WHEN v_meta_type='withdrawal_fee_refund' THEN 'fees_income' ELSE 'general' END) ELSE '{}'::jsonb END);
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.finalize_treasury_momo_deposit(p_reference text,p_status text,p_error text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.treasury_momo_deposits; v_fee numeric:=0; v_net numeric;
BEGIN
  SELECT * INTO d FROM public.treasury_momo_deposits WHERE reference=p_reference FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','not found'); END IF;
  IF d.posted OR d.status IN ('completed','failed') THEN RETURN jsonb_build_object('ok',true,'status',d.status,'already',true); END IF;
  IF p_status='completed' THEN
    IF d.provider='yo' THEN v_fee:=ROUND(d.amount*0.03); END IF;
    v_net:=d.amount-v_fee;
    IF v_fee<0 OR v_net<=0 OR d.amount IS DISTINCT FROM v_net+v_fee THEN RAISE EXCEPTION 'Invalid provider fee calculation'; END IF;
    PERFORM public.treasury_account_post(d.account_code,'credit',d.amount,'external',d.reference,NULL,NULL,NULL,
      'Mobile money deposit via '||CASE WHEN d.provider='yo' THEN 'Yo Payments' ELSE 'GosentePay' END||' from '||d.phone,
      d.initiated_by,jsonb_build_object('provider',d.provider,'phone',d.phone,'momo_deposit',true,'gross_amount',d.amount));
    PERFORM public.record_treasury_entry('credit',d.amount,CASE WHEN d.provider='yo' THEN 'yo_payments'::treasury_channel ELSE 'other'::treasury_channel END,
      'deposit',d.reference,d.initiated_by,NULL,'Cash in via '||CASE WHEN d.provider='yo' THEN 'Yo Payments' ELSE 'GosentePay' END||' from '||d.phone||COALESCE(' — '||d.note,''),d.initiated_by,
      jsonb_build_object('provider',d.provider,'treasury_account',d.account_code,'momo_deposit',true,'gross_amount',d.amount));
    IF v_fee>0 THEN
      PERFORM public.treasury_account_post(d.account_code,'debit',v_fee,'external',d.reference||'-PROVIDER-FEE',NULL,NULL,NULL,
        'Yo collection charge on '||d.reference,'system',jsonb_build_object('kind','provider_fee','provider','yo','momo_deposit',true,'deposit_reference',d.reference,'gross_amount',d.amount,'net_amount',v_net));
      PERFORM public.record_treasury_entry('debit',v_fee,'yo_payments','fee',d.reference||'-PROVIDER-FEE',d.initiated_by,NULL,
        'Yo collection charge on '||d.reference,'system',jsonb_build_object('kind','provider_fee','provider','yo','momo_deposit',true,'deposit_reference',d.reference,'gross_amount',d.amount,'net_amount',v_net));
    END IF;
    UPDATE public.treasury_momo_deposits SET status='completed',posted=true,provider_fee=v_fee,net_amount=v_net,completed_at=now() WHERE id=d.id;
  ELSIF p_status='failed' THEN UPDATE public.treasury_momo_deposits SET status='failed',error_message=p_error,completed_at=now() WHERE id=d.id; END IF;
  RETURN jsonb_build_object('ok',true,'status',p_status,'provider_fee',v_fee,'net_amount',v_net);
END $$;
REVOKE ALL ON FUNCTION public.finalize_treasury_momo_deposit(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_treasury_momo_deposit(text,text,text) TO service_role;

NOTIFY pgrst,'reload schema';