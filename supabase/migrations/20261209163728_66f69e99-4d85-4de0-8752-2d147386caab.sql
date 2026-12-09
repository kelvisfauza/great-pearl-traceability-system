CREATE OR REPLACE FUNCTION public.trg_loan_evaluation_fee_to_profits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_fee numeric; v_loan text; v_ref text;
BEGIN
  IF NEW.amount IS NULL OR NEW.amount <= 0 THEN RETURN NEW; END IF;
  IF lower(COALESCE(NEW.metadata->>'source','')) NOT IN ('loan_disbursement','loan_topup_disbursement') THEN RETURN NEW; END IF;
  v_fee := COALESCE(NULLIF(NEW.metadata->>'evaluation_fee','')::numeric, 0);
  v_loan := NEW.metadata->>'loan_id';
  IF v_fee <= 0 OR v_loan IS NULL THEN RETURN NEW; END IF;
  v_ref := 'LOAN-EVALFEE-' || v_loan;
  IF EXISTS (SELECT 1 FROM treasury_account_entries WHERE reference = v_ref AND account_code = 'profits') THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.treasury_account_post('loans_overdrafts','debit',v_fee,'profits',v_ref,NULL,NULL,NULL,
      'Loan evaluation fee moved to Profits','system',jsonb_build_object('loan_id',v_loan,'type','loan_evaluation_fee'));
    PERFORM public.treasury_account_post('profits','credit',v_fee,'loans_overdrafts',v_ref,NULL,NULL,NULL,
      'Loan evaluation fee','system',jsonb_build_object('loan_id',v_loan,'type','loan_evaluation_fee'));
  EXCEPTION WHEN others THEN
    RAISE WARNING 'Evaluation fee transfer skipped for loan %: %', v_loan, SQLERRM;
  END;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.trg_loan_evaluation_fee_to_profits() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS loan_evaluation_fee_to_profits ON public.ledger_entries;
CREATE TRIGGER loan_evaluation_fee_to_profits AFTER INSERT ON public.ledger_entries
FOR EACH ROW EXECUTE FUNCTION public.trg_loan_evaluation_fee_to_profits();