CREATE OR REPLACE FUNCTION approval_private.decide_withdrawal_admin(
  p_request_id uuid, p_decision text, p_reason text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.approval_requests%ROWTYPE; me public.employees%ROWTYPE; v_name text; v_now timestamptz := now(); v_new text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'code','signed_out','error','Please sign in again.'); END IF;
  IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Only active administrators can decide this withdrawal.'); END IF;
  IF p_decision NOT IN ('approve','reject') THEN RETURN jsonb_build_object('ok',false,'code','invalid','error','Unknown decision.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  v_name := COALESCE(me.name, me.email, 'Admin');
  SELECT * INTO r FROM public.approval_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR lower(COALESCE(r.request_type,'')) <> 'withdrawal' THEN RETURN jsonb_build_object('ok',false,'code','not_found','error','Withdrawal not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'code','stale','error','This withdrawal changed since you opened it. Refresh and check again.','status',r.status); END IF;
  IF r.status NOT IN ('pending_approval','pending_admin_2','pending_admin_3','Finance Approved','Pending Admin') THEN
    RETURN jsonb_build_object('ok',false,'code','already_handled','error','This withdrawal has already been handled.','status',r.status); END IF;
  IF lower(COALESCE(r.requestedby,'')) IN (lower(COALESCE(me.email,'-')), lower(COALESCE(me.name,'-')), lower(COALESCE(auth.jwt()->>'email','-')))
     OR (r.details->>'user_id') = auth.uid()::text THEN
    RETURN jsonb_build_object('ok',false,'code','self_approval','error','You cannot approve your own withdrawal request.'); END IF;

  IF p_decision = 'reject' THEN
    UPDATE public.approval_requests SET status='rejected', rejection_reason=COALESCE(NULLIF(trim(p_reason),''),'Rejected by Administrator'),
      approved_by=v_name, updated_at=v_now WHERE id=p_request_id;
  ELSIF COALESCE(r.requires_three_approvals,false) AND r.admin_approved_1_at IS NULL THEN
    UPDATE public.approval_requests SET admin_approved_1_at=v_now, admin_approved_1_by=v_name, status='pending_admin_2', updated_at=v_now WHERE id=p_request_id;
  ELSE
    IF COALESCE(r.requires_three_approvals,false) THEN
      IF lower(r.admin_approved_1_by) IN (lower(v_name), lower(COALESCE(me.email,'-'))) THEN
        RETURN jsonb_build_object('ok',false,'code','duplicate_approver','error','You already approved this withdrawal as Admin 1. A different administrator must provide the second approval.'); END IF;
      UPDATE public.approval_requests SET admin_approved_2_at=v_now, admin_approved_2_by=v_name WHERE id=p_request_id;
    ELSE
      UPDATE public.approval_requests SET admin_approved_1_at=v_now, admin_approved_1_by=v_name WHERE id=p_request_id;
    END IF;
    UPDATE public.approval_requests SET approved_at=v_now, approved_by=v_name, status='pending_finance',
      admin_final_approval=true, admin_final_approval_at=v_now, admin_final_approval_by=v_name, updated_at=v_now WHERE id=p_request_id;
  END IF;
  SELECT status INTO v_new FROM public.approval_requests WHERE id=p_request_id;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES ('WITHDRAWAL_ADMIN_'||upper(p_decision),'approval_requests',p_request_id::text,
    jsonb_build_object('from_status',r.status,'to_status',v_new,'amount',r.amount,'actor_name',v_name,'channel','shared_server_check'),
    NULLIF(trim(COALESCE(p_reason,'')),''), COALESCE(me.email, auth.jwt()->>'email','unknown'),'Admin');
  RETURN jsonb_build_object('ok',true,'status',v_new);
END $$;

CREATE OR REPLACE FUNCTION approval_private.decide_deletion_request(
  p_request_id uuid, p_decision text, p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.deletion_requests%ROWTYPE; me public.employees%ROWTYPE; v_name text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'code','signed_out','error','Please sign in again.'); END IF;
  IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Only active administrators can decide deletion requests.'); END IF;
  IF p_decision NOT IN ('approve','reject') THEN RETURN jsonb_build_object('ok',false,'code','invalid','error','Unknown decision.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  v_name := COALESCE(me.name, me.email, 'Admin');
  SELECT * INTO r FROM public.deletion_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','not_found','error','Request not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'code','stale','error','This request changed since you opened it. Refresh and check again.'); END IF;
  IF lower(COALESCE(r.status,'')) <> 'pending' THEN RETURN jsonb_build_object('ok',false,'code','already_handled','error','This request has already been handled.'); END IF;
  -- Existing web behaviour allowed self-decision on deletions; keep it unchanged except approvals of one's own request.
  IF p_decision='approve' AND lower(COALESCE(r.requested_by,'')) IN (lower(COALESCE(me.email,'-')), lower(COALESCE(me.name,'-'))) THEN
    RETURN jsonb_build_object('ok',false,'code','self_approval','error','You cannot approve your own deletion request.'); END IF;
  UPDATE public.deletion_requests SET status=CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,
    reviewed_by=v_name, reviewed_at=now(), updated_at=now(),
    admin_comments=CASE WHEN p_decision='reject' THEN NULLIF(trim(COALESCE(p_comments,'')),'') ELSE NULL END
  WHERE id=p_request_id;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES ('DELETION_REQUEST_'||upper(p_decision),'deletion_requests',p_request_id::text,
    jsonb_build_object('target_table',r.table_name,'target_record',r.record_id,'actor_name',v_name,'channel','shared_server_check'),
    NULLIF(trim(COALESCE(p_comments,'')),''), COALESCE(me.email,'unknown'),'Admin');
  RETURN jsonb_build_object('ok',true,'status',CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END);
END $$;

CREATE OR REPLACE FUNCTION approval_private.finance_release_withdrawal(
  p_request_id uuid, p_voucher text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.approval_requests%ROWTYPE; me public.employees%ROWTYPE; v_name text; v_now timestamptz := now();
  v_ch text; v_ref text; v_pay text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'code','signed_out','error','Please sign in again.'); END IF;
  IF NOT public.can_approve_finance() THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Only Finance approvers can release withdrawals.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  IF me.id IS NULL OR COALESCE(me.disabled,false) THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Your account cannot release payments.'); END IF;
  v_name := COALESCE(me.name, me.email, 'Finance');
  SELECT * INTO r FROM public.approval_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND OR lower(COALESCE(r.request_type,'')) <> 'withdrawal' THEN RETURN jsonb_build_object('ok',false,'code','not_found','error','Withdrawal not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'code','stale','error','This withdrawal changed since you opened it. Refresh and check again.'); END IF;
  IF r.status <> 'pending_finance' THEN RETURN jsonb_build_object('ok',false,'code','already_handled','error','This withdrawal is not waiting for Finance.','status',r.status); END IF;
  IF NOT COALESCE(r.admin_final_approval,false) OR r.admin_approved_1_at IS NULL
     OR (COALESCE(r.requires_three_approvals,false) AND r.admin_approved_2_at IS NULL) THEN
    RETURN jsonb_build_object('ok',false,'code','approvals_missing','error','All required Admin approvals are not complete yet.'); END IF;
  IF lower(COALESCE(r.requestedby,'')) IN (lower(COALESCE(me.email,'-')), lower(v_name)) OR (r.details->>'user_id') = auth.uid()::text THEN
    RETURN jsonb_build_object('ok',false,'code','self_approval','error','You cannot release your own withdrawal request.'); END IF;
  IF lower(v_name) IN (lower(COALESCE(r.admin_approved_1_by,'-')), lower(COALESCE(r.admin_approved_2_by,'-')), lower(COALESCE(r.admin_final_approval_by,'-')))
     OR lower(COALESCE(me.email,'-')) IN (lower(COALESCE(r.admin_approved_1_by,'-')), lower(COALESCE(r.admin_approved_2_by,'-'))) THEN
    RETURN jsonb_build_object('ok',false,'code','duplicate_approver','error','You approved this as Admin — a different person must release it.'); END IF;
  v_ch := COALESCE(r.channel, r.payment_channel, 'MOBILE_MONEY');
  v_pay := CASE WHEN v_ch IN ('CASH','BANK') THEN 'sent' ELSE 'processing' END;
  v_ref := CASE WHEN v_ch='CASH' THEN COALESCE('CASH-'||NULLIF(trim(p_voucher),''),'CASH-COLLECT')
                WHEN v_ch='BANK' THEN COALESCE('BANK-'||NULLIF(trim(p_voucher),''),'BANK-MANUAL') ELSE r.payout_ref END;
  UPDATE public.approval_requests SET finance_approved=true, finance_reviewed=true, finance_approved_at=v_now, finance_approved_by=v_name,
    approved_at=v_now, approved_by=v_name, status='approved', payout_status=v_pay, payout_attempted_at=v_now, payout_ref=v_ref, updated_at=v_now
  WHERE id=p_request_id;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,performed_by,department)
  VALUES ('WITHDRAWAL_FINANCE_RELEASE','approval_requests',p_request_id::text,
    jsonb_build_object('amount',r.amount,'channel',v_ch,'actor_name',v_name,'channel_check','shared_server_check'), COALESCE(me.email,'unknown'),'Finance');
  RETURN jsonb_build_object('ok',true,'status','approved','payout_status',v_pay,'payout_ref',v_ref,'channel',v_ch);
END $$;

REVOKE ALL ON FUNCTION approval_private.decide_withdrawal_admin(uuid,text,text,timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION approval_private.decide_deletion_request(uuid,text,text,timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION approval_private.finance_release_withdrawal(uuid,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approval_private.decide_withdrawal_admin(uuid,text,text,timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION approval_private.decide_deletion_request(uuid,text,text,timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION approval_private.finance_release_withdrawal(uuid,text,timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.decide_withdrawal_admin(p_request_id uuid, p_decision text, p_reason text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT approval_private.decide_withdrawal_admin(p_request_id,p_decision,p_reason,p_expected_updated_at); $$;
CREATE OR REPLACE FUNCTION public.decide_deletion_request(p_request_id uuid, p_decision text, p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT approval_private.decide_deletion_request(p_request_id,p_decision,p_comments,p_expected_updated_at); $$;
CREATE OR REPLACE FUNCTION public.finance_release_withdrawal(p_request_id uuid, p_voucher text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT approval_private.finance_release_withdrawal(p_request_id,p_voucher,p_expected_updated_at); $$;
REVOKE ALL ON FUNCTION public.decide_withdrawal_admin(uuid,text,text,timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_deletion_request(uuid,text,text,timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finance_release_withdrawal(uuid,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_withdrawal_admin(uuid,text,text,timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decide_deletion_request(uuid,text,text,timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.finance_release_withdrawal(uuid,text,timestamptz) TO authenticated, service_role;