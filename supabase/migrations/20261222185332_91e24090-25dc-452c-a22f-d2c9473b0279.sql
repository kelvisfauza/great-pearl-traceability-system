CREATE OR REPLACE FUNCTION loan_approval_private.link_evaluation_to_loan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_eval uuid;
BEGIN
  BEGIN
    IF NEW.employee_email IS NULL OR COALESCE(NEW.approved_via_appeal, false) THEN
      RETURN NEW;
    END IF;

    SELECT e.id INTO v_eval
    FROM public.loan_evaluations e
    WHERE lower(e.employee_email) = lower(NEW.employee_email)
      AND e.applied_loan_id IS NULL
      AND e.decision <> 'deny'
      AND e.created_at <= NEW.created_at
      AND e.valid_until >= NEW.created_at
    ORDER BY e.created_at DESC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_eval IS NOT NULL THEN
      UPDATE public.loan_evaluations
      SET applied_loan_id = NEW.id,
          fee_charged = true,
          fee_charged_at = COALESCE(fee_charged_at, now()),
          fee_charge_method = COALESCE(fee_charge_method, 'loan_principal')
      WHERE id = v_eval;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'link_evaluation_to_loan failed for loan %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION loan_approval_private.link_evaluation_to_loan() FROM PUBLIC;

DROP TRIGGER IF EXISTS loan_link_evaluation ON public.loans;
CREATE TRIGGER loan_link_evaluation
AFTER INSERT ON public.loans
FOR EACH ROW EXECUTE FUNCTION loan_approval_private.link_evaluation_to_loan();