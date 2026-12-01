CREATE OR REPLACE FUNCTION public.decide_admin_approval(
  p_request_id uuid, p_decision text, p_reason text DEFAULT NULL,
  p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r public.approval_requests%ROWTYPE;
  me public.employees%ROWTYPE;
  v_name text; v_now timestamptz := now();
  v_is_wd boolean; v_adv boolean; v_three boolean; v_new_status text; v_stage text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'code','signed_out','error','Please sign in again.'); END IF;
  IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Only active administrators can decide this request.'); END IF;
  IF p_decision NOT IN ('approve','reject') THEN RETURN jsonb_build_object('ok',false,'code','invalid','error','Unknown decision.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  v_name := COALESCE(me.name, me.email, 'Admin');

  SELECT * INTO r FROM public.approval_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','not_found','error','Request not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'code','stale','error','This request changed since you opened it. Refresh and check again.','status',r.status);
  END IF;
  IF lower(COALESCE(r.status,'')) NOT IN ('pending','pending admin','pending admin 2','pending_admin','pending_admin_2') THEN
    RETURN jsonb_build_object('ok',false,'code','already_handled','error','This request has already been handled.','status',r.status);
  END IF;
  IF lower(COALESCE(r.requestedby,'')) IN (lower(COALESCE(me.email,'-')), lower(COALESCE(auth.jwt()->>'email','-'))) THEN
    RETURN jsonb_build_object('ok',false,'code','self_approval','error','You cannot decide your own request.');
  END IF;

  v_adv := r.type = 'Salary Advance';
  v_is_wd := lower(COALESCE(r.type,'')) LIKE '%withdrawal%' OR COALESCE((r.details->>'is_withdrawal')::boolean,false)
             OR lower(COALESCE(r.details->>'request_type','')) = 'withdrawal';
  v_three := NOT v_adv AND COALESCE(r.amount,0) > CASE WHEN v_is_wd THEN 150000 ELSE 50000 END;

  IF p_decision = 'reject' THEN
    UPDATE public.approval_requests SET status='Rejected', updated_at=v_now,
      rejection_reason=COALESCE(NULLIF(trim(p_reason),''),'Rejected by Administrator'),
      rejection_comments=COALESCE(NULLIF(trim(p_comments),''), rejection_comments)
    WHERE id=p_request_id;
    v_new_status := 'Rejected';
  ELSIF v_three AND NOT COALESCE(r.admin_approved_1,false) THEN
    UPDATE public.approval_requests SET admin_approved_1=true, admin_approved_1_at=v_now, admin_approved_1_by=v_name,
      requires_three_approvals=true, status='Pending Admin 2', approval_stage='pending_admin_2', updated_at=v_now
    WHERE id=p_request_id;
    v_new_status := 'Pending Admin 2';
  ELSIF v_three THEN
    IF r.admin_approved_1_by = v_name OR lower(r.admin_approved_1_by) = lower(COALESCE(me.email,'-')) THEN
      RETURN jsonb_build_object('ok',false,'code','duplicate_approver','error','You already approved this request as Admin 1. A different administrator must provide the second approval.');
    END IF;
    UPDATE public.approval_requests SET admin_approved_2=true, admin_approved_2_at=v_now, admin_approved_2_by=v_name,
      admin_approved=true, admin_approved_by=v_name, admin_approved_at=v_now,
      admin_final_approval=true, admin_final_approval_at=v_now, admin_final_approval_by=v_name,
      status='Pending Finance', approval_stage='pending_finance', updated_at=v_now
    WHERE id=p_request_id;
    v_new_status := 'Pending Finance';
  ELSE
    IF v_adv THEN v_new_status := 'Approved'; v_stage := 'approved'; ELSE v_new_status := 'Pending Finance'; v_stage := 'pending_finance'; END IF;
    UPDATE public.approval_requests SET admin_approved=true, admin_approved_by=v_name, admin_approved_at=v_now,
      admin_final_approval=true, admin_final_approval_at=v_now, admin_final_approval_by=v_name,
      status=v_new_status, approval_stage=v_stage, updated_at=v_now,
      finance_approved=CASE WHEN v_adv THEN true ELSE finance_approved END,
      finance_approved_by=CASE WHEN v_adv THEN 'AUTO (Salary Advance)' ELSE finance_approved_by END,
      finance_approved_at=CASE WHEN v_adv THEN v_now ELSE finance_approved_at END
    WHERE id=p_request_id;
  END IF;

  SELECT status INTO v_new_status FROM public.approval_requests WHERE id=p_request_id;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES ('ADMIN_APPROVAL_'||upper(p_decision),'approval_requests',p_request_id::text,
    jsonb_build_object('from_status',r.status,'to_status',v_new_status,'amount',r.amount,'type',r.type,'actor_name',v_name,'channel','shared_server_check'),
    NULLIF(trim(COALESCE(p_reason,'')),''), COALESCE(me.email, auth.jwt()->>'email','unknown'),'Admin');

  RETURN jsonb_build_object('ok',true,'status',v_new_status);
END $$;

REVOKE ALL ON FUNCTION public.decide_admin_approval(uuid,text,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_admin_approval(uuid,text,text,text,timestamptz) TO authenticated, service_role;