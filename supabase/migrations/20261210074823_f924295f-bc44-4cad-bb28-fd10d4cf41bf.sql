CREATE OR REPLACE FUNCTION public.trg_treasury_accounts_post()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_acc TEXT; v_amt NUMERIC; v_email TEXT; v_name TEXT; v_desc TEXT; v_by TEXT; v_uid UUID;
        v_principal NUMERIC; v_interest NUMERIC; v_meta JSONB;
        v_od NUMERIC; v_wallet NUMERIC; v_src TEXT; v_lo_bal NUMERIC;
        v_loan_id UUID; v_paid_before NUMERIC; v_total NUMERIC; v_loan_principal NUMERIC;
        v_principal_before NUMERIC; v_principal_after NUMERIC; v_split BOOLEAN := false;
BEGIN
  v_amt := ABS(COALESCE(NEW.amount,0));
  IF v_amt = 0 THEN RETURN NEW; END IF;
  IF COALESCE((NEW.metadata->>'bypass_treasury_accounts')::boolean,false) THEN RETURN NEW; END IF;
  v_desc := COALESCE(NEW.metadata->>'description', NEW.entry_type::text);
  v_by := COALESCE(NEW.metadata->>'initiated_by', NEW.metadata->>'admin_email', 'system');
  BEGIN v_uid := NEW.user_id::uuid; EXCEPTION WHEN others THEN v_uid := NULL; END;
  SELECT email, name INTO v_email, v_name FROM public.employees
   WHERE (v_uid IS NOT NULL AND auth_user_id = v_uid) OR email = NEW.user_id LIMIT 1;
  v_meta := jsonb_build_object('ledger_entry_id', NEW.id, 'source', NEW.source_category, 'meta_type', NEW.metadata->>'type', 'auto', true);
  v_acc := public.treasury_resolve_account(NEW.source_category, NEW.metadata->>'type', NEW.entry_type::text, NEW.amount);
  v_src := UPPER(COALESCE(NEW.source_category,''));

  -- Portion of this movement that belongs to the overdraft (below-zero) zone.
  v_od := public.treasury_overdraft_portion(NEW.user_id::text, NEW.amount, true);
  v_wallet := v_amt - v_od;

  IF NEW.amount > 0 THEN
    -- Wallet credit: repaid overdraft returns to Loans & Overdrafts; the rest grows User Wallets.
    IF v_od > 0 THEN
      PERFORM public.treasury_account_post('loans_overdrafts','credit',v_od, COALESCE(v_acc,'external'), NEW.reference, NEW.id, v_email, v_name, 'Overdraft recovered — '||v_desc, v_by, v_meta || jsonb_build_object('overdraft_recovery', true));
    END IF;
    IF v_wallet > 0 THEN
      PERFORM public.treasury_account_post('user_wallets','credit',v_wallet, COALESCE(v_acc,'external'), NEW.reference, NEW.id, v_email, v_name, v_desc, v_by, v_meta);
    END IF;
    IF v_acc = 'invest_earn' THEN
      v_principal := LEAST(v_amt, COALESCE((NEW.metadata->>'principal')::numeric, v_amt));
      v_interest := GREATEST(v_amt - v_principal, 0);
      PERFORM public.treasury_account_post('invest_earn','debit',v_principal,'user_wallets',NEW.reference,NEW.id,v_email,v_name,'Investment principal returned — '||v_desc,v_by,v_meta);
      IF v_interest > 0 THEN
        PERFORM public.treasury_account_post('profits','debit',v_interest,'user_wallets',NEW.reference,NEW.id,v_email,v_name,'Investment interest paid — '||v_desc,v_by,v_meta);
      END IF;
    ELSIF v_acc IS NOT NULL THEN
      PERFORM public.treasury_account_post(v_acc,'debit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta);
    END IF;
  ELSE
    -- Wallet debit: wallet-funded part leaves User Wallets; overdraft part is lent by Loans & Overdrafts.
    IF v_wallet > 0 THEN
      PERFORM public.treasury_account_post('user_wallets','debit',v_wallet, COALESCE(v_acc,'external'), NEW.reference, NEW.id, v_email, v_name, v_desc, v_by, v_meta);
    END IF;
    IF v_od > 0 THEN
      SELECT balance INTO v_lo_bal FROM public.treasury_accounts WHERE code='loans_overdrafts';
      IF v_src IN ('OVERDRAFT_INTEREST','OVERDRAFT_FEE','OVERDRAFT_PENALTY') AND v_lo_bal < v_od THEN
        -- Receivable accrual while the lending pot is empty: fall back to User Wallets so the charge still posts.
        PERFORM public.treasury_account_post('user_wallets','debit',v_od, COALESCE(v_acc,'external'), NEW.reference, NEW.id, v_email, v_name, v_desc, v_by, v_meta || jsonb_build_object('overdraft_fallback', true));
      ELSE
        PERFORM public.treasury_account_post('loans_overdrafts','debit',v_od, COALESCE(v_acc,'external'), NEW.reference, NEW.id, v_email, v_name, 'Overdraft funding — '||v_desc, v_by, v_meta || jsonb_build_object('overdraft_draw', true));
      END IF;
    END IF;
    IF v_acc IS NOT NULL THEN
      IF v_src = 'LOAN_REPAYMENT'
         AND COALESCE(NEW.metadata->>'loan_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        v_loan_id := (NEW.metadata->>'loan_id')::uuid;
        SELECT loan_amount, total_repayable INTO v_loan_principal, v_total
        FROM public.loans WHERE id = v_loan_id;
        IF FOUND THEN
          -- Net previous cash repayments; positive reversal entries reduce the paid total.
          SELECT GREATEST(0, COALESCE(SUM(-le.amount),0)) INTO v_paid_before
          FROM public.ledger_entries le
          WHERE le.id <> NEW.id
            AND UPPER(COALESCE(le.source_category,'')) = 'LOAN_REPAYMENT'
            AND le.metadata->>'loan_id' = NEW.metadata->>'loan_id';

          IF v_total >= v_loan_principal AND v_total > 0 THEN
            v_principal_before := ROUND(LEAST(v_paid_before,v_total) * v_loan_principal / v_total);
            v_principal_after := ROUND(LEAST(v_paid_before + v_amt,v_total) * v_loan_principal / v_total);
            v_principal := LEAST(v_amt, GREATEST(0, v_principal_after - v_principal_before));
          ELSE
            v_principal := LEAST(v_amt, GREATEST(0, v_loan_principal - v_paid_before));
          END IF;
          v_interest := v_amt - v_principal;
          v_split := true;
        END IF;
      END IF;

      IF v_split THEN
        -- Suppress the legacy whole-repayment transfer, then route each portion once.
        PERFORM public.treasury_account_post('loans_overdrafts','credit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,
          v_meta || jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'principal_portion',v_principal,'interest_portion',v_interest));
        IF v_principal > 0 THEN
          PERFORM public.treasury_account_post('loans_overdrafts','debit',v_principal,'invest_earn',NEW.reference,NEW.id,v_email,v_name,'Loan principal returned to Invest & Earn',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_principal_repayment'));
          PERFORM public.treasury_account_post('invest_earn','credit',v_principal,'loans_overdrafts',NEW.reference,NEW.id,v_email,v_name,'Loan principal repaid',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_principal_repayment'));
        END IF;
        IF v_interest > 0 THEN
          PERFORM public.treasury_account_post('loans_overdrafts','debit',v_interest,'profits',NEW.reference,NEW.id,v_email,v_name,'Loan interest moved to Profits',v_by,jsonb_build_object('lending_pool',true,'loan_id',v_loan_id,'type','loan_interest_repayment'));
          PERFORM public.treasury_account_post('profits','credit',v_interest,'loans_overdrafts',NEW.reference,NEW.id,v_email,v_name,'Loan interest earned',v_by,jsonb_build_object('loan_id',v_loan_id,'type','loan_interest_repayment'));
        END IF;
      ELSE
        -- Legacy fallback only when no usable saved loan is linked to the entry.
        PERFORM public.treasury_account_post(v_acc,'credit',v_amt,'user_wallets',NEW.reference,NEW.id,v_email,v_name,v_desc,v_by,v_meta);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;