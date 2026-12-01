DROP FUNCTION public.decide_withdrawal_admin(uuid,text,text,timestamptz);
DROP FUNCTION public.finance_release_withdrawal(uuid,text,timestamptz);
DROP FUNCTION approval_private.decide_withdrawal_admin(uuid,text,text,timestamptz);
DROP FUNCTION approval_private.finance_release_withdrawal(uuid,text,timestamptz);

CREATE OR REPLACE FUNCTION approval_private.decide_finance_approval(
  p_request_id uuid, p_decision text, p_reason text DEFAULT NULL, p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.approval_requests%ROWTYPE; me public.employees%ROWTYPE; v_name text; v_email text; v_now timestamptz := now(); v_new text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok',false,'code','signed_out','error','Please sign in again.'); END IF;
  IF NOT public.can_approve_finance() THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Only Finance approvers can decide this request.'); END IF;
  IF p_decision NOT IN ('approve','reject') THEN RETURN jsonb_build_object('ok',false,'code','invalid','error','Unknown decision.'); END IF;
  SELECT * INTO me FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  IF me.id IS NULL OR COALESCE(me.disabled,false) THEN RETURN jsonb_build_object('ok',false,'code','forbidden','error','Your account cannot decide Finance approvals.'); END IF;
  v_name := COALESCE(me.name, me.email, 'Finance'); v_email := lower(COALESCE(me.email,'-'));
  SELECT * INTO r FROM public.approval_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','not_found','error','Request not found.'); END IF;
  IF p_expected_updated_at IS NOT NULL AND r.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('ok',false,'code','stale','error','This request changed since you opened it. Refresh and check again.','status',r.status); END IF;
  IF r.status NOT IN ('Pending Finance','Admin Approved') THEN
    RETURN jsonb_build_object('ok',false,'code','already_handled','error','This request is not waiting for Finance.','status',r.status); END IF;
  IF lower(COALESCE(r.requestedby,'')) IN (v_email, lower(v_name)) OR lower(COALESCE(r.requestedby_name,'')) = lower(v_name) THEN
    RETURN jsonb_build_object('ok',false,'code','self_approval','error','You cannot approve your own request. Policy requires a different person to review and approve your submissions.'); END IF;
  IF p_decision='approve' THEN
    IF NOT (COALESCE(r.admin_approved,false) OR COALESCE(r.admin_final_approval,false))
       OR (COALESCE(r.requires_three_approvals,false) AND NOT COALESCE(r.admin_approved_2,false) AND r.admin_approved_2_at IS NULL) THEN
      RETURN jsonb_build_object('ok',false,'code','approvals_missing','error','All required Admin approvals are not complete yet.'); END IF;
    IF EXISTS (SELECT 1 FROM unnest(ARRAY[r.admin_approved_by,r.admin_approved_1_by,r.admin_approved_2_by,r.admin_final_approval_by]) a
               WHERE lower(a) IN (v_email, lower(v_name))) THEN
      RETURN jsonb_build_object('ok',false,'code','duplicate_approver','error','You already approved this request at an earlier stage. A different person must give the Finance approval.'); END IF;
  END IF;
  UPDATE public.approval_requests SET finance_reviewed=(p_decision='approve'), finance_review_at=v_now, finance_review_by=v_name,
    finance_approved=(p_decision='approve'), finance_approved_by=v_name, finance_approved_at=v_now, updated_at=v_now,
    status=CASE WHEN p_decision='approve' THEN 'Approved' ELSE 'Rejected' END,
    approval_stage=CASE WHEN p_decision='approve' THEN 'approved' ELSE approval_stage END,
    rejection_reason=CASE WHEN p_decision='reject' THEN COALESCE(NULLIF(trim(p_reason),''),'Rejected by Finance') ELSE rejection_reason END,
    rejection_comments=CASE WHEN p_decision='reject' THEN COALESCE(NULLIF(trim(p_comments),''),rejection_comments) ELSE rejection_comments END
  WHERE id=p_request_id;
  v_new := CASE WHEN p_decision='approve' THEN 'Approved' ELSE 'Rejected' END;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES ('FINANCE_APPROVAL_'||upper(p_decision),'approval_requests',p_request_id::text,
    jsonb_build_object('from_status',r.status,'to_status',v_new,'amount',r.amount,'type',r.type,'actor_name',v_name,'channel','shared_server_check'),
    NULLIF(trim(COALESCE(p_reason,'')),''), COALESCE(me.email,'unknown'),'Finance');
  RETURN jsonb_build_object('ok',true,'status',v_new);
END $$;
REVOKE ALL ON FUNCTION approval_private.decide_finance_approval(uuid,text,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approval_private.decide_finance_approval(uuid,text,text,text,timestamptz) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.decide_finance_approval(p_request_id uuid, p_decision text, p_reason text DEFAULT NULL, p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT approval_private.decide_finance_approval(p_request_id,p_decision,p_reason,p_comments,p_expected_updated_at); $$;
REVOKE ALL ON FUNCTION public.decide_finance_approval(uuid,text,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_finance_approval(uuid,text,text,text,timestamptz) TO authenticated, service_role;