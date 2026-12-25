-- ---------- Loan repayment requests an administrator sends for the borrower's consent ----------
CREATE TABLE public.loan_repayment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  borrower_user_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  requested_by_name text NOT NULL,
  amount numeric NOT NULL,
  reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  paid_amount numeric,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX loan_repayment_requests_loan_id_idx ON public.loan_repayment_requests (loan_id);
CREATE INDEX loan_repayment_requests_borrower_idx ON public.loan_repayment_requests (borrower_user_id, status);
GRANT SELECT ON public.loan_repayment_requests TO authenticated;
GRANT ALL ON public.loan_repayment_requests TO service_role;
ALTER TABLE public.loan_repayment_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loan_repayment_requests_read" ON public.loan_repayment_requests FOR SELECT TO authenticated
  USING (borrower_user_id = (select auth.uid()) OR (select public.is_current_user_admin()));

-- ---------- Penalties an administrator waived ----------
CREATE TABLE public.loan_penalty_waivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  reason text NOT NULL,
  waived_by uuid NOT NULL,
  waived_by_name text NOT NULL,
  penalty_before numeric NOT NULL,
  penalty_after numeric NOT NULL,
  balance_before numeric NOT NULL,
  balance_after numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loan_penalty_waivers_loan_id_idx ON public.loan_penalty_waivers (loan_id);
GRANT SELECT ON public.loan_penalty_waivers TO authenticated;
GRANT ALL ON public.loan_penalty_waivers TO service_role;
ALTER TABLE public.loan_penalty_waivers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loan_penalty_waivers_read" ON public.loan_penalty_waivers FOR SELECT TO authenticated
  USING ((select public.is_current_user_admin()));

-- ---------- An administrator asks a borrower to repay from their wallet ----------
CREATE OR REPLACE FUNCTION public.request_loan_wallet_repayment(p_loan_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_admin record;
  v_loan public.loans%ROWTYPE;
  v_borrower uuid;
  v_payoff numeric;
  v_ref text;
  v_id uuid;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT COALESCE(public.is_current_user_admin(), false) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only administrators can ask for a loan repayment.');
  END IF;
  SELECT name, email INTO v_admin FROM public.employees WHERE auth_user_id = v_caller LIMIT 1;

  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This loan could not be found.');
  END IF;
  IF lower(COALESCE(v_loan.employee_email, '')) = lower(COALESCE(v_admin.email, '-')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'own_loan', 'message', 'You cannot ask for a repayment on your own loan.');
  END IF;
  IF v_loan.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_active', 'message', 'This loan is not open for repayment.');
  END IF;
  SELECT auth_user_id INTO v_borrower FROM public.employees
   WHERE lower(email) = lower(v_loan.employee_email) AND auth_user_id IS NOT NULL LIMIT 1;
  IF v_borrower IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'no_account', 'message', 'This person has no sign-in to approve with.');
  END IF;

  v_payoff := public.loan_early_payoff(v_loan);
  IF v_payoff <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'nothing_owed', 'message', 'Nothing is owed on this loan.');
  END IF;
  IF p_amount IS NULL OR p_amount <> floor(p_amount) OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff, 'message', 'Enter the amount in whole shillings.');
  END IF;
  IF p_amount > v_payoff THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff,
      'message', 'The most that can be paid on this loan now is UGX ' || to_char(v_payoff, 'FM999,999,999,990') || '.');
  END IF;
  IF p_amount < 500 AND p_amount < v_payoff THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'payoff', v_payoff, 'message', 'Minimum amount is UGX 500.');
  END IF;

  UPDATE public.loan_repayment_requests SET status = 'expired', decided_at = now()
   WHERE loan_id = p_loan_id AND status = 'pending' AND expires_at <= now();
  IF EXISTS (SELECT 1 FROM public.loan_repayment_requests WHERE loan_id = p_loan_id AND status = 'pending') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'waiting', 'message', 'A repayment request is already waiting for this person''s approval.');
  END IF;

  v_ref := 'LOANREPAY-WALLET-' || substring(p_loan_id::text, 1, 8) || '-'
    || lpad(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint::text, 13, '0') || '-'
    || substring(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  INSERT INTO public.loan_repayment_requests (loan_id, borrower_user_id, requested_by, requested_by_name, amount, reference)
  VALUES (p_loan_id, v_borrower, v_caller, COALESCE(NULLIF(trim(v_admin.name), ''), 'An administrator'), p_amount, v_ref)
  RETURNING id INTO v_id;

  -- The borrower is told on their phone; a notice that cannot be saved never stops the request.
  BEGIN
    INSERT INTO public.notifications (title, message, type, priority, target_user_id)
    VALUES ('Loan repayment needs your approval',
      COALESCE(NULLIF(trim(v_admin.name), ''), 'An administrator') || ' asked to repay UGX ' || to_char(p_amount, 'FM999,999,999,990')
        || ' of your loan from your wallet. Open the app to approve or decline. Nothing is taken unless you approve.',
      'system', 'high', v_borrower);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'amount', p_amount);
END $$;

-- ---------- The borrower approves or declines; approving pays through the existing wallet repayment ----------
CREATE OR REPLACE FUNCTION public.decide_loan_repayment_request(p_id uuid, p_approve boolean, p_seen_amount numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_req public.loan_repayment_requests%ROWTYPE;
  v_payoff numeric;
  v_amount numeric;
  v_result jsonb;
  v_name text;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  -- One decision at a time per request.
  SELECT * INTO v_req FROM public.loan_repayment_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_req.borrower_user_id <> v_caller THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This request could not be found.');
  END IF;
  IF v_req.status = 'approved' THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'status', 'approved', 'amount', COALESCE(v_req.paid_amount, v_req.amount));
  END IF;
  IF v_req.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'closed', 'message', 'This request is no longer open.');
  END IF;
  IF v_req.expires_at <= now() THEN
    UPDATE public.loan_repayment_requests SET status = 'expired', decided_at = now() WHERE id = p_id;
    RETURN jsonb_build_object('ok', false, 'code', 'closed', 'message', 'This request has expired. Nothing was taken.');
  END IF;
  SELECT name INTO v_name FROM public.employees WHERE auth_user_id = v_caller LIMIT 1;

  IF NOT COALESCE(p_approve, false) THEN
    UPDATE public.loan_repayment_requests SET status = 'declined', decided_at = now() WHERE id = p_id;
    BEGIN
      INSERT INTO public.notifications (title, message, type, priority, target_user_id)
      VALUES ('Loan repayment declined', COALESCE(v_name, 'The borrower') || ' declined the repayment of UGX '
        || to_char(v_req.amount, 'FM999,999,999,990') || ' from their wallet. Nothing was taken.', 'system', 'high', v_req.requested_by);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    RETURN jsonb_build_object('ok', true, 'status', 'declined');
  END IF;

  v_payoff := public.loan_early_payoff_by_id(v_req.loan_id);
  IF COALESCE(v_payoff, 0) <= 0 THEN
    UPDATE public.loan_repayment_requests SET status = 'cancelled', decided_at = now() WHERE id = p_id;
    RETURN jsonb_build_object('ok', false, 'code', 'closed', 'message', 'Nothing is owed on this loan any more. Nothing was taken.');
  END IF;
  -- Never more than what is owed today.
  v_amount := LEAST(v_req.amount, v_payoff);
  IF p_seen_amount IS DISTINCT FROM v_amount THEN
    RETURN jsonb_build_object('ok', false, 'code', 'changed', 'amount', v_amount,
      'message', 'The amount has changed. Please check the new figure and approve again.');
  END IF;

  -- The existing borrower routine checks the payoff and the wallet's own money and saves everything in one step.
  v_result := public.repay_loan_from_wallet(v_req.loan_id, v_amount, v_req.reference, v_payoff);
  IF COALESCE((v_result->>'ok')::boolean, false) THEN
    UPDATE public.loan_repayment_requests SET status = 'approved', paid_amount = v_amount, decided_at = now() WHERE id = p_id;
    BEGIN
      INSERT INTO public.notifications (title, message, type, priority, target_user_id)
      VALUES ('Loan repayment approved', COALESCE(v_name, 'The borrower') || ' approved the repayment of UGX '
        || to_char(v_amount, 'FM999,999,999,990') || ' from their wallet. It has been taken off the loan.', 'system', 'high', v_req.requested_by);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    RETURN v_result || jsonb_build_object('status', 'approved');
  END IF;
  RETURN v_result;
END $$;

-- ---------- An administrator waives penalties still owed on a loan ----------
CREATE OR REPLACE FUNCTION public.waive_loan_penalty(p_loan_id uuid, p_amount numeric, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_admin record;
  v_loan public.loans%ROWTYPE;
  v_max numeric;
  v_penalty numeric;
  v_balance numeric;
  v_borrower uuid;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT COALESCE(public.is_current_user_admin(), false) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Only administrators can waive a penalty.');
  END IF;
  IF length(trim(COALESCE(p_reason, ''))) < 5 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'reason', 'message', 'Write the reason for waiving this penalty.');
  END IF;
  SELECT name, email INTO v_admin FROM public.employees WHERE auth_user_id = v_caller LIMIT 1;

  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'This loan could not be found.');
  END IF;
  IF lower(COALESCE(v_loan.employee_email, '')) = lower(COALESCE(v_admin.email, '-')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'own_loan', 'message', 'You cannot waive a penalty on your own loan.');
  END IF;
  IF v_loan.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_active', 'message', 'This loan is not open.');
  END IF;

  -- Only a penalty that is still owed can be waived; a penalty already paid is not given back here.
  v_max := floor(LEAST(GREATEST(0, COALESCE(v_loan.penalty_amount, 0)), GREATEST(0, COALESCE(v_loan.remaining_balance, 0))));
  IF v_max <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'none', 'max', 0, 'message', 'This loan has no penalty still owed.');
  END IF;
  IF p_amount IS NULL OR p_amount <> floor(p_amount) OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'max', v_max, 'message', 'Enter the amount in whole shillings.');
  END IF;
  IF p_amount > v_max THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount', 'max', v_max,
      'message', 'The most that can be waived on this loan is UGX ' || to_char(v_max, 'FM999,999,999,990') || '.');
  END IF;

  v_penalty := COALESCE(v_loan.penalty_amount, 0) - p_amount;
  v_balance := GREATEST(0, COALESCE(v_loan.remaining_balance, 0) - p_amount);
  UPDATE public.loans
     SET penalty_amount = v_penalty,
         remaining_balance = v_balance,
         status = CASE WHEN v_balance <= 0 THEN 'completed' ELSE status END,
         is_defaulted = CASE WHEN v_balance <= 0 THEN false ELSE is_defaulted END,
         updated_at = now()
   WHERE id = p_loan_id;
  -- A waiver that clears the loan leaves nothing to collect on its remaining installments.
  IF v_balance <= 0 THEN
    UPDATE public.loan_repayments SET status = 'waived' WHERE loan_id = p_loan_id AND status IN ('pending', 'overdue');
  END IF;

  INSERT INTO public.loan_penalty_waivers (loan_id, amount, reason, waived_by, waived_by_name, penalty_before, penalty_after, balance_before, balance_after)
  VALUES (p_loan_id, p_amount, trim(p_reason), v_caller, COALESCE(NULLIF(trim(v_admin.name), ''), 'An administrator'),
    COALESCE(v_loan.penalty_amount, 0), v_penalty, COALESCE(v_loan.remaining_balance, 0), v_balance);

  BEGIN
    SELECT auth_user_id INTO v_borrower FROM public.employees
     WHERE lower(email) = lower(v_loan.employee_email) AND auth_user_id IS NOT NULL LIMIT 1;
    IF v_borrower IS NOT NULL THEN
      INSERT INTO public.notifications (title, message, type, priority, target_user_id)
      VALUES ('Loan penalty waived', 'A penalty of UGX ' || to_char(p_amount, 'FM999,999,999,990')
        || ' on your loan has been waived. You now owe UGX ' || to_char(v_balance, 'FM999,999,999,990') || '.', 'system', 'normal', v_borrower);
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN jsonb_build_object('ok', true, 'amount', p_amount, 'penalty', v_penalty, 'remaining', v_balance, 'closed', v_balance <= 0);
END $$;

REVOKE ALL ON FUNCTION public.request_loan_wallet_repayment(uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_loan_repayment_request(uuid, boolean, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.waive_loan_penalty(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_loan_wallet_repayment(uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decide_loan_repayment_request(uuid, boolean, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.waive_loan_penalty(uuid, numeric, text) TO authenticated, service_role;

-- ---------- The borrower's and the administrator's phones hear about a request at once ----------
CREATE OR REPLACE FUNCTION public.doorbell_loan_repayment_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY[NEW.borrower_user_id, NEW.requested_by], 'loan_repayment_requests_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.doorbell_loan_repayment_request() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER doorbell_loan_repayment_request AFTER INSERT OR UPDATE ON public.loan_repayment_requests
  FOR EACH ROW EXECUTE FUNCTION public.doorbell_loan_repayment_request();