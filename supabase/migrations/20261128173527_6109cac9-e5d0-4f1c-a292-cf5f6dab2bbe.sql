CREATE SCHEMA IF NOT EXISTS payout_reconciliation_private;
REVOKE ALL ON SCHEMA payout_reconciliation_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA payout_reconciliation_private TO service_role;
CREATE OR REPLACE FUNCTION payout_reconciliation_private.reconcile_withdrawal(p_request_id uuid, p_reference text, p_outcome text, p_evidence jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r public.approval_requests%ROWTYPE; v_wallet text; v_ref text; v_rows jsonb; v_restored numeric := 0; v_principal numeric; v_before numeric; v_after numeric;
BEGIN
 SELECT * INTO r FROM public.approval_requests WHERE id=p_request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF r.payout_provider <> 'gosente' OR r.payout_ref IS DISTINCT FROM p_reference THEN RAISE EXCEPTION 'Payment reference changed'; END IF;
 IF NOT (lower(coalesce(r.type,''))='withdrawal request' OR lower(coalesce(r.details->>'request_type',''))='withdrawal') THEN RAISE EXCEPTION 'Only wallet withdrawals may be reconciled'; END IF;
 IF p_outcome NOT IN ('successful','failed') OR p_evidence->>'transaction_status' IS DISTINCT FROM p_outcome OR p_evidence->>'ref' IS DISTINCT FROM p_reference OR (p_evidence->>'amount')::numeric IS DISTINCT FROM r.amount THEN RAISE EXCEPTION 'Confirmed matching provider evidence required'; END IF;
 IF r.payout_status='failed' AND r.details->'payout_verification'->>'status'='failed' THEN RETURN jsonb_build_object('ok',true,'already_reconciled',true,'restored',0); END IF;
 IF r.payout_status NOT IN ('sent','processing') THEN RAISE EXCEPTION 'Payment is not awaiting reconciliation'; END IF;
 IF p_outcome='failed' THEN
  IF EXISTS(SELECT 1 FROM public.partial_payments WHERE source_type='expense' AND source_id=p_request_id::text AND paid_amount>0) THEN RAISE EXCEPTION 'Part-paid withdrawals need separate reconciliation'; END IF;
  v_wallet := r.details->>'user_id'; v_ref := 'WD-APPROVAL-'||r.id::text;
  IF coalesce(v_wallet,'')='' THEN RAISE EXCEPTION 'Wallet owner missing'; END IF;
  SELECT coalesce(sum(amount),0) INTO v_before FROM public.ledger_entries WHERE user_id=v_wallet;
  SELECT -amount INTO v_principal FROM public.ledger_entries WHERE user_id=v_wallet AND reference=v_ref AND source_category='WITHDRAWAL' AND metadata->>'approval_request_id'=r.id::text FOR UPDATE;
  IF v_principal IS NOT NULL AND v_principal<>r.amount THEN RAISE EXCEPTION 'Wallet debit does not match withdrawal'; END IF;
  SELECT jsonb_agg(to_jsonb(l)),coalesce(-sum(l.amount),0) INTO v_rows,v_restored FROM public.ledger_entries l WHERE user_id=v_wallet AND (reference=v_ref OR (reference=v_ref||'-FEE' AND metadata->>'withdrawal_charge_atomic'='true'));
  IF v_principal IS NULL AND v_restored<>0 THEN RAISE EXCEPTION 'Unmatched wallet debit needs review'; END IF;
  DELETE FROM public.ledger_entries WHERE user_id=v_wallet AND reference=v_ref AND source_category='WITHDRAWAL' AND metadata->>'approval_request_id'=r.id::text;
  SELECT coalesce(sum(amount),0) INTO v_after FROM public.ledger_entries WHERE user_id=v_wallet;
  IF abs((v_after-v_before)-v_restored)>0.001 THEN RAISE EXCEPTION 'Wallet restoration did not match principal and fee'; END IF;
  PERFORM public.gosentepay_reverse_payout(p_reference,'Confirmed failed withdrawal');
 END IF;
 UPDATE public.approval_requests SET payout_status=CASE WHEN p_outcome='failed' THEN 'failed' ELSE 'sent' END,payout_error=CASE WHEN p_outcome='failed' THEN 'GosentePay confirmed the transfer failed. Wallet principal and service charge restored; Finance may retry.' ELSE NULL END,payout_completed_at=CASE WHEN p_outcome='successful' THEN now() ELSE NULL END,details=coalesce(r.details,'{}'::jsonb)||jsonb_build_object('payout_verification',jsonb_build_object('status',p_outcome,'reference',p_reference,'checked_at',now(),'wallet_restored',v_restored), 'total_deducted',CASE WHEN p_outcome='failed' THEN 0 ELSE coalesce((r.details->>'total_deducted')::numeric,r.amount) END),updated_at=now() WHERE id=r.id;
 INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department) VALUES('WITHDRAWAL_PROVIDER_RECONCILED','approval_requests',r.id::text,jsonb_build_object('reference',p_reference,'outcome',p_outcome,'amount',r.amount,'wallet_restored',v_restored,'removed_ledger_entries',coalesce(v_rows,'[]'::jsonb),'provider_evidence',p_evidence),'Provider-confirmed payout outcome; no payout resubmitted','system','Finance');
 RETURN jsonb_build_object('ok',true,'outcome',p_outcome,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.reconcile_gosente_withdrawal(p_request_id uuid,p_reference text,p_outcome text,p_evidence jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,pg_temp AS $$ SELECT payout_reconciliation_private.reconcile_withdrawal(p_request_id,p_reference,p_outcome,p_evidence); $$;
REVOKE ALL ON FUNCTION public.reconcile_gosente_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_gosente_withdrawal(uuid,text,text,jsonb) TO service_role;
DO $$
DECLARE v_result jsonb; v_sum numeric; v_after numeric; v_audits bigint;
BEGIN
 SELECT coalesce(sum(amount),0) INTO v_sum FROM public.ledger_entries WHERE user_id='010f057a-92e3-479d-89b2-a801ef851949';
 BEGIN
  v_result := public.reconcile_gosente_withdrawal('f462603f-9dd2-4b55-ae74-9c9318faca9a','AR-f462603f-1795886362364','failed','{"transaction_status":"failed","ref":"AR-f462603f-1795886362364","amount":70000}'::jsonb);
  IF (v_result->>'restored')::numeric<>72200 THEN RAISE EXCEPTION 'Expected exact UGX 72,200 restoration'; END IF;
  SELECT coalesce(sum(amount),0) INTO v_after FROM public.ledger_entries WHERE user_id='010f057a-92e3-479d-89b2-a801ef851949';
  IF abs(v_after-v_sum-72200)>0.001 THEN RAISE EXCEPTION 'Wallet delta incorrect'; END IF;
  v_result := public.reconcile_gosente_withdrawal('f462603f-9dd2-4b55-ae74-9c9318faca9a','AR-f462603f-1795886362364','failed','{"transaction_status":"failed","ref":"AR-f462603f-1795886362364","amount":70000}'::jsonb);
  IF NOT (v_result->>'already_reconciled')::boolean OR (v_result->>'restored')::numeric<>0 THEN RAISE EXCEPTION 'Duplicate restoration was not blocked'; END IF;
  SELECT count(*) INTO v_audits FROM public.audit_logs WHERE record_id='f462603f-9dd2-4b55-ae74-9c9318faca9a' AND action='WITHDRAWAL_PROVIDER_RECONCILED';
  IF v_audits<>1 THEN RAISE EXCEPTION 'Expected one audit record'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='Rollback successful recovery test';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;
SELECT public.reconcile_gosente_withdrawal('f462603f-9dd2-4b55-ae74-9c9318faca9a','AR-f462603f-1795886362364','failed','{"transaction_status":"failed","ref":"AR-f462603f-1795886362364","amount":70000}'::jsonb);