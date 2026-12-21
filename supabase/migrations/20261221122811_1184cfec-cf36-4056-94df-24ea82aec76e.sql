-- Approving a loan and putting the money in the borrower's wallet, in one step or not at all.
-- The website's approval saves the loan, its installments and the wallet credit as separate writes; this
-- routine makes the same writes together, so a loan can never be left approved without its money or its
-- installments, and can never be paid out twice. Used by the phone's approvals.
CREATE OR REPLACE FUNCTION public.approve_loan_and_disburse(
  p_loan_id uuid,
  p_expected_updated_at timestamptz,
  p_start_date date,
  p_end_date date,
  p_next_deduction_date date,
  p_disbursed numeric,
  p_installments jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  l public.loans%ROWTYPE;
  v_actor text := lower(coalesce(public.get_current_user_email(), ''));
  v_today date := (now() AT TIME ZONE 'Africa/Kampala')::date;
  v_fee constant numeric := 10000;
  v_risk numeric;
  v_disbursed numeric;
  v_user uuid;
  v_count integer;
  v_sum numeric;
  v_bad integer;
  v_settled uuid[] := '{}';
  v_topup boolean;
BEGIN
  IF auth.uid() IS NULL OR v_actor = '' OR NOT coalesce(public.is_current_user_admin(), false) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_admin', 'error', 'Only signed-in administrators can approve loans.');
  END IF;

  SELECT * INTO l FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'error', 'This loan could not be found.');
  END IF;
  IF l.status <> 'pending_admin' OR coalesce(l.admin_approved, false) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_waiting', 'error', 'This loan is not awaiting administrator approval.');
  END IF;
  IF p_expected_updated_at IS NOT NULL AND l.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok', false, 'code', 'changed', 'error', 'This loan changed since you opened it. Refresh and review it again.');
  END IF;
  IF v_actor = lower(coalesce(l.employee_email, '')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'own_loan', 'error', 'Another administrator must review your own loan.');
  END IF;
  IF v_actor IN (lower(coalesce(l.guarantor_email, '')), lower(coalesce(l.guarantor2_email, ''))) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'guaranteed', 'error', 'Another administrator must approve a loan you guarantee.');
  END IF;

  -- The money that reaches the wallet is worked out here: the 10,000 evaluation fee and the risk cover
  -- stay with the company, and a top-up pays only the new money less installments due within 7 days.
  v_topup := coalesce(l.is_topup, false);
  v_risk := CASE WHEN v_topup THEN 0 ELSE coalesce(l.risk_cover_fee, 0) END;
  v_disbursed := CASE WHEN v_topup
    THEN greatest(0, coalesce(l.original_loan_amount, l.loan_amount) - v_fee - coalesce(l.topup_installment_deduction, 0))
    ELSE greatest(0, l.loan_amount - v_fee - v_risk) END;
  IF p_disbursed IS DISTINCT FROM v_disbursed THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount_changed', 'disbursed', v_disbursed, 'error', 'The amount to pay out changed since it was shown. Refresh and review the loan again.');
  END IF;

  IF p_start_date IS DISTINCT FROM v_today OR p_end_date IS NULL OR p_end_date < p_start_date OR p_next_deduction_date IS NULL OR p_next_deduction_date < p_start_date THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_schedule', 'error', 'The repayment dates did not match today. Try again.');
  END IF;
  IF p_installments IS NULL OR jsonb_typeof(p_installments) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_schedule', 'error', 'The repayment schedule is missing.');
  END IF;
  SELECT count(*), coalesce(sum((e->>'amount_due')::numeric), 0),
         count(*) FILTER (WHERE (e->>'amount_due')::numeric <= 0 OR (e->>'due_date')::date < p_start_date OR (e->>'installment_number')::integer IS NULL)
    INTO v_count, v_sum, v_bad FROM jsonb_array_elements(p_installments) e;
  -- Installments are whole shillings rounded up, so together they cover the loan and overshoot by less than a shilling each.
  IF v_count < 1 OR v_count > 200 OR v_bad > 0 OR v_sum < l.total_repayable OR v_sum > l.total_repayable + v_count
     OR (SELECT count(DISTINCT (e->>'installment_number')::integer) FROM jsonb_array_elements(p_installments) e) <> v_count THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_schedule', 'error', 'The repayment schedule does not add up to the loan. Nothing was saved.');
  END IF;

  SELECT e.auth_user_id INTO v_user FROM public.employees e WHERE e.email = l.employee_email AND e.auth_user_id IS NOT NULL LIMIT 1;
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'no_wallet', 'error', 'The borrower has no wallet to receive the money. Nothing was saved.');
  END IF;

  IF v_topup AND l.parent_loan_id IS NOT NULL THEN
    IF jsonb_typeof(l.topup_settled_installments) = 'array' THEN
      SELECT coalesce(array_agg(x::uuid), '{}') INTO v_settled FROM jsonb_array_elements_text(l.topup_settled_installments) x;
    END IF;
    IF EXISTS (SELECT 1 FROM public.loan_repayments r WHERE r.loan_id = l.parent_loan_id AND r.status IN ('pending', 'partial', 'overdue')
               AND r.due_date < v_today AND NOT (r.id = ANY (v_settled))) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'topup_overdue', 'error', 'The borrower now has an overdue installment on the loan being topped up. Ask them to pay it and request the top-up again.');
    END IF;
  END IF;

  -- The saved loan guard checks guarantors, signed terms and signed revisions on this update and refuses otherwise.
  UPDATE public.loans SET admin_approved = true, admin_approved_by = public.get_current_user_email(), admin_approved_at = now(),
    status = 'active', start_date = p_start_date, end_date = p_end_date, next_deduction_date = p_next_deduction_date, disbursed_amount = v_disbursed
  WHERE id = l.id;

  INSERT INTO public.loan_repayments (loan_id, installment_number, amount_due, due_date)
  SELECT l.id, (e->>'installment_number')::integer, (e->>'amount_due')::numeric, (e->>'due_date')::date
  FROM jsonb_array_elements(p_installments) e ORDER BY 2;

  IF v_topup AND l.parent_loan_id IS NOT NULL THEN
    UPDATE public.loans SET status = 'topped_up', remaining_balance = 0 WHERE id = l.parent_loan_id;
    UPDATE public.loan_repayments SET status = 'paid', amount_paid = amount_due, paid_date = v_today, deducted_from = 'topup', payment_reference = 'TOPUP-' || l.id
    WHERE id = ANY (v_settled) AND loan_id = l.parent_loan_id;
    DELETE FROM public.loan_repayments WHERE loan_id = l.parent_loan_id AND status = 'pending';
  END IF;

  -- One wallet credit per loan: the reference is unique, so a second one can never be saved.
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, metadata)
  VALUES (v_user::text, 'DEPOSIT', v_disbursed, 'LOAN-DISBURSE-' || l.id,
    jsonb_build_object('loan_id', l.id, 'duration_months', l.duration_months, 'interest_rate', l.interest_rate, 'principal', l.loan_amount,
      'evaluation_fee', v_fee, 'risk_cover_fee', v_risk, 'source', CASE WHEN v_topup THEN 'loan_topup_disbursement' ELSE 'loan_disbursement' END,
      'repayment_frequency', coalesce(l.repayment_frequency, 'monthly'), 'approved_from', 'phone')
    || CASE WHEN v_topup THEN jsonb_build_object('parent_loan_id', l.parent_loan_id, 'additional_amount', v_disbursed, 'rolled_over_balance', l.loan_amount - v_disbursed) ELSE '{}'::jsonb END);

  RETURN jsonb_build_object('ok', true, 'disbursed', v_disbursed, 'installments', v_count, 'settled', coalesce(array_length(v_settled, 1), 0));
END;
$function$;

REVOKE ALL ON FUNCTION public.approve_loan_and_disburse(uuid, timestamptz, date, date, date, numeric, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_loan_and_disburse(uuid, timestamptz, date, date, date, numeric, jsonb) TO authenticated, service_role;