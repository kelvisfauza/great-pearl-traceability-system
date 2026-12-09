INSERT INTO public.treasury_accounts (code,name,description,kind,balance,low_balance_threshold,allow_negative,is_active,sort_order)
VALUES ('loan_insurance_reserve','Loan Insurance Reserve','Risk cover fees on higher-risk loans; covers loans written off','fund',0,0,false,true,45)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS risk_cover_rate numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_cover_fee numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.trg_loan_evaluation_fee_to_profits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_fee numeric; v_risk numeric; v_loan text; v_ref text; v_rref text;
BEGIN
  IF NEW.amount IS NULL OR NEW.amount <= 0 THEN RETURN NEW; END IF;
  IF lower(COALESCE(NEW.metadata->>'source','')) NOT IN ('loan_disbursement','loan_topup_disbursement') THEN RETURN NEW; END IF;
  v_loan := NEW.metadata->>'loan_id';
  IF v_loan IS NULL THEN RETURN NEW; END IF;
  v_fee := COALESCE(NULLIF(NEW.metadata->>'evaluation_fee','')::numeric, 0);
  v_risk := COALESCE(NULLIF(NEW.metadata->>'risk_cover_fee','')::numeric, 0);
  v_ref := 'LOAN-EVALFEE-' || v_loan;
  v_rref := 'LOAN-RISKCOVER-' || v_loan;
  IF v_fee > 0 AND NOT EXISTS (SELECT 1 FROM treasury_account_entries WHERE reference = v_ref AND account_code = 'profits') THEN
    BEGIN
      PERFORM public.treasury_account_post('loans_overdrafts','debit',v_fee,'profits',v_ref,NULL,NULL,NULL,'Loan evaluation fee moved to Profits','system',jsonb_build_object('loan_id',v_loan,'type','loan_evaluation_fee'));
      PERFORM public.treasury_account_post('profits','credit',v_fee,'loans_overdrafts',v_ref,NULL,NULL,NULL,'Loan evaluation fee','system',jsonb_build_object('loan_id',v_loan,'type','loan_evaluation_fee'));
    EXCEPTION WHEN others THEN RAISE WARNING 'Evaluation fee transfer skipped for loan %: %', v_loan, SQLERRM; END;
  END IF;
  IF v_risk > 0 AND NOT EXISTS (SELECT 1 FROM treasury_account_entries WHERE reference = v_rref AND account_code = 'loan_insurance_reserve') THEN
    BEGIN
      PERFORM public.treasury_account_post('loans_overdrafts','debit',v_risk,'loan_insurance_reserve',v_rref,NULL,NULL,NULL,'Risk cover fee moved to Loan Insurance Reserve','system',jsonb_build_object('loan_id',v_loan,'type','loan_risk_cover_fee'));
      PERFORM public.treasury_account_post('loan_insurance_reserve','credit',v_risk,'loans_overdrafts',v_rref,NULL,NULL,NULL,'Loan risk cover fee','system',jsonb_build_object('loan_id',v_loan,'type','loan_risk_cover_fee'));
    EXCEPTION WHEN others THEN RAISE WARNING 'Risk cover transfer skipped for loan %: %', v_loan, SQLERRM; END;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.trg_loan_evaluation_fee_to_profits() FROM public, anon, authenticated;