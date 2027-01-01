CREATE OR REPLACE FUNCTION public.alert_borrow_to_invest()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_loan numeric := 0; v_recent numeric := 0; v_od numeric := 0; v_msg text;
BEGIN
  SELECT coalesce(sum(remaining_balance) FILTER (WHERE status IN ('active','approved','disbursed','overdue') AND remaining_balance > 0),0),
         coalesce(sum(coalesce(disbursed_amount, loan_amount)) FILTER (WHERE admin_approved_at >= now() - interval '30 days' AND status IN ('active','approved','disbursed','overdue') AND remaining_balance > 0),0)
    INTO v_loan, v_recent
    FROM loans WHERE lower(employee_email) = lower(NEW.user_email);
  SELECT coalesce(sum(outstanding_balance),0) INTO v_od
    FROM overdraft_accounts WHERE outstanding_balance > 0
      AND (user_id = NEW.user_id OR lower(employee_email) = lower(NEW.user_email));

  -- Only someone who still owes money is flagged; a loan repaid in full is not borrowing to invest.
  IF v_loan > 0 OR v_od > 0 THEN
    v_msg := coalesce(NEW.employee_name, NEW.user_email) || ' started an investment of UGX ' || to_char(NEW.amount,'FM999,999,999')
      || ' while owing: loan UGX ' || to_char(v_loan,'FM999,999,990')
      || ', overdraft UGX ' || to_char(v_od,'FM999,999,990')
      || CASE WHEN v_recent > 0 THEN ', loan money received in the last 30 days UGX ' || to_char(v_recent,'FM999,999,990') ELSE '' END
      || '. Possible borrowing to invest. Please review.';
    INSERT INTO notifications (title, message, type, priority, target_user_id)
    SELECT DISTINCT 'Borrowed money invested?', v_msg, 'system_red_flag', 'high', ur.user_id
      FROM user_roles ur WHERE ur.role::text IN ('admin','super_admin','Administrator','Super Admin');
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  RETURN NEW; -- an alert must never block the investment
END $function$;

CREATE OR REPLACE FUNCTION approval_private.set_withdrawal_approved_amount(p_request_id uuid, p_amount numeric, p_expected_updated_at timestamp with time zone DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r public.approval_requests%ROWTYPE;
  me public.employees%ROWTYPE;
  v_name text; v_email text; v_now timestamptz := now(); v_status text; v_stage text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Please sign in again.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  IF me.id IS NULL OR COALESCE(me.disabled,false) THEN RETURN jsonb_build_object('ok',false,'error','Your account cannot change this request.'); END IF;
  v_name := COALESCE(me.name, me.email); v_email := lower(COALESCE(me.email,'-'));

  SELECT * INTO r FROM public.approval_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','Request not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'error','This request changed since you opened it. Refresh and check again.');
  END IF;
  IF NOT (lower(COALESCE(r.type,'')) LIKE '%withdrawal%' OR lower(COALESCE(r.details->>'request_type','')) = 'withdrawal') THEN
    RETURN jsonb_build_object('ok',false,'error','Only a withdrawal can be approved at a lower amount.');
  END IF;
  v_status := lower(COALESCE(r.status,''));
  IF v_status IN ('pending','pending admin','pending admin 2','pending_admin','pending_admin_2') THEN
    v_stage := 'Admin';
    IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'error','Only an administrator can change the amount at this stage.'); END IF;
    IF lower(COALESCE(r.admin_approved_1_by,'')) IN (lower(v_name), v_email) THEN
      RETURN jsonb_build_object('ok',false,'error','You gave the first approval. A different administrator must decide it now.');
    END IF;
  ELSIF r.status IN ('Pending Finance','Admin Approved') THEN
    v_stage := 'Finance';
    IF NOT public.can_approve_finance() THEN RETURN jsonb_build_object('ok',false,'error','Only Finance can change the amount at this stage.'); END IF;
  ELSE
    RETURN jsonb_build_object('ok',false,'error','This request is no longer waiting for a decision.');
  END IF;
  IF lower(COALESCE(r.requestedby,'')) IN (v_email, lower(v_name)) OR lower(COALESCE(r.requestedby_name,'')) = lower(v_name) THEN
    RETURN jsonb_build_object('ok',false,'error','You cannot change your own request.');
  END IF;
  IF COALESCE(r.payout_status,'') <> '' THEN
    RETURN jsonb_build_object('ok',false,'error','A payment was already tried for this request, so its amount cannot change.');
  END IF;
  IF p_amount IS NULL OR p_amount <> trunc(p_amount) OR p_amount < 2000 THEN
    RETURN jsonb_build_object('ok',false,'error','Enter a whole amount of at least UGX 2,000.');
  END IF;
  IF p_amount >= COALESCE(r.amount,0) THEN
    RETURN jsonb_build_object('ok',false,'error','The amount can only be lowered, below what was asked for.');
  END IF;

  UPDATE public.approval_requests SET
    amount = p_amount,
    -- At or below UGX 150,000 one administrator is enough, so the second-approver flag no longer applies.
    requires_three_approvals = CASE WHEN p_amount <= 150000 THEN false ELSE requires_three_approvals END,
    details = COALESCE(details,'{}'::jsonb) || jsonb_build_object(
      'original_amount', COALESCE((details->>'original_amount')::numeric, r.amount),
      'amount_reduced_from', r.amount,
      'amount_reduced_by', v_name,
      'amount_reduced_stage', v_stage,
      'amount_reduced_at', v_now),
    updated_at = v_now
  WHERE id = p_request_id;

  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES ('WITHDRAWAL_AMOUNT_REDUCED','approval_requests',p_request_id::text,
    jsonb_build_object('from_amount',r.amount,'to_amount',p_amount,'status',r.status,'actor_name',v_name,'stage',v_stage),
    'Approved at a lower amount; the rest stays in the wallet', COALESCE(me.email,'unknown'), v_stage);

  RETURN jsonb_build_object('ok',true,'amount',p_amount,'from_amount',r.amount,'updated_at',v_now);
END $function$;

REVOKE ALL ON FUNCTION approval_private.set_withdrawal_approved_amount(uuid, numeric, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approval_private.set_withdrawal_approved_amount(uuid, numeric, timestamp with time zone) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_withdrawal_approved_amount(p_request_id uuid, p_amount numeric, p_expected_updated_at timestamp with time zone DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ SELECT approval_private.set_withdrawal_approved_amount(p_request_id,p_amount,p_expected_updated_at); $function$;

REVOKE ALL ON FUNCTION public.set_withdrawal_approved_amount(uuid, numeric, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_withdrawal_approved_amount(uuid, numeric, timestamp with time zone) TO authenticated, service_role;

GRANT DELETE ON public.notifications TO authenticated;
CREATE POLICY "Users delete their own notifications" ON public.notifications
  FOR DELETE TO authenticated USING (target_user_id = auth.uid());