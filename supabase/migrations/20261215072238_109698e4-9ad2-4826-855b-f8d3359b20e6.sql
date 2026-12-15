CREATE OR REPLACE FUNCTION payout_reconciliation_private.reconcile_withdrawal(p_request_id uuid,p_reference text,p_outcome text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  r public.approval_requests%ROWTYPE;
  v_wallet text;
  v_ref text;
  v_rows jsonb;
  v_restored numeric:=0;
  v_principal numeric;
  v_before numeric;
  v_after numeric;
  v_fee numeric;
  v_expected_fee numeric;
  v_principal_at timestamptz;
BEGIN
  SELECT * INTO r FROM public.approval_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
  IF r.payout_provider<>'gosente' OR r.payout_ref IS DISTINCT FROM p_reference THEN RAISE EXCEPTION 'Payment reference changed'; END IF;
  IF NOT (lower(COALESCE(r.type,''))='withdrawal request' OR lower(COALESCE(r.details->>'request_type',''))='withdrawal') THEN RAISE EXCEPTION 'Only wallet withdrawals may be reconciled'; END IF;
  IF p_outcome NOT IN ('successful','failed') OR p_evidence->>'transaction_status' IS DISTINCT FROM p_outcome OR p_evidence->>'ref' IS DISTINCT FROM p_reference OR (p_evidence->>'amount')::numeric IS DISTINCT FROM r.amount THEN
    RAISE EXCEPTION 'Confirmed matching provider evidence required';
  END IF;
  IF r.payout_status='failed' AND r.details->'payout_verification'->>'status'='failed' THEN
    RETURN jsonb_build_object('ok',true,'already_reconciled',true,'restored',0);
  END IF;
  IF r.payout_status NOT IN ('sent','processing','uncertain') THEN RAISE EXCEPTION 'Payment is not awaiting reconciliation'; END IF;
  v_wallet:=r.details->>'user_id';
  IF COALESCE(v_wallet,'')='' THEN RAISE EXCEPTION 'Wallet owner missing'; END IF;
  v_fee:=public.withdrawal_service_charge(r.amount);
  SELECT l.reference INTO v_ref FROM public.ledger_entries l
  WHERE l.user_id=v_wallet AND l.source_category='WITHDRAWAL' AND l.metadata->>'approval_request_id'=r.id::text
    AND l.metadata->>'payout_reference'=p_reference
  ORDER BY l.created_at DESC LIMIT 1;
  IF v_ref IS NULL AND EXISTS(
    SELECT 1 FROM public.ledger_entries l WHERE l.user_id=v_wallet AND l.reference='WD-APPROVAL-'||r.id::text
      AND l.source_category='WITHDRAWAL' AND l.metadata->>'approval_request_id'=r.id::text
  ) THEN v_ref:='WD-APPROVAL-'||r.id::text; END IF;

  IF p_outcome='successful' THEN
    SELECT l.created_at INTO v_principal_at FROM public.ledger_entries l
    WHERE l.user_id=v_wallet AND l.reference=v_ref AND l.source_category='WITHDRAWAL'
      AND l.metadata->>'approval_request_id'=r.id::text AND l.amount=-r.amount;
    IF v_principal_at IS NOT NULL THEN
      -- Preserve the charge rules that were live when each historical debit was written.
      v_expected_fee:=CASE
        WHEN v_principal_at < timestamptz '2026-11-07 11:18:24+00' THEN 0
        WHEN v_principal_at < timestamptz '2026-11-16 06:58:22+00' THEN
          CASE WHEN r.amount<500 THEN 0 WHEN r.amount<=60000 THEN 1100 WHEN r.amount<=500000 THEN 1700 WHEN r.amount<=1000000 THEN 2500 ELSE 2900 END
        ELSE v_fee
      END;
    END IF;
    IF v_ref IS NULL OR v_principal_at IS NULL
       OR (v_expected_fee>0 AND NOT EXISTS(
         SELECT 1 FROM public.ledger_entries l
         WHERE l.user_id=v_wallet AND l.reference=v_ref||'-FEE' AND l.amount=-v_expected_fee
       )) THEN
      PERFORM public.treasury_raise_alert('user_wallets',r.amount+COALESCE(v_expected_fee,v_fee),p_reference,
        'Successful withdrawal '||p_reference||' for '||COALESCE(r.requestedby_name,'staff')||' is missing its exact wallet principal or service charge. Do not retry the payout; restore and review the wallet accounting.',
        jsonb_build_object('source_table','approval_requests','source_id',r.id,'provider_reference',p_reference,'integrity','successful_wallet_debit_missing'));
      RETURN jsonb_build_object('ok',false,'error','Successful payout is missing its exact wallet principal or service charge');
    END IF;
  ELSE
    IF EXISTS(SELECT 1 FROM public.partial_payments WHERE source_type='expense' AND source_id=p_request_id::text AND paid_amount>0) THEN RAISE EXCEPTION 'Part-paid withdrawals need separate reconciliation'; END IF;
    IF v_ref IS NULL THEN v_ref:='WD-APPROVAL-'||r.id::text||'-'||p_reference; END IF;
    v_before:=public.get_effective_wallet_balance(v_wallet);
    SELECT -amount INTO v_principal FROM public.ledger_entries
    WHERE user_id=v_wallet AND reference=v_ref AND source_category='WITHDRAWAL' AND metadata->>'approval_request_id'=r.id::text FOR UPDATE;
    IF v_principal IS NOT NULL AND v_principal<>r.amount THEN RAISE EXCEPTION 'Wallet debit does not match withdrawal'; END IF;
    SELECT jsonb_agg(to_jsonb(l)),COALESCE(-sum(l.amount),0) INTO v_rows,v_restored FROM public.ledger_entries l
    WHERE l.user_id=v_wallet AND (l.reference=v_ref OR (l.reference=v_ref||'-FEE' AND l.metadata->>'withdrawal_charge_atomic'='true'));
    IF v_principal IS NULL AND v_restored<>0 THEN RAISE EXCEPTION 'Unmatched wallet debit needs review'; END IF;
    DELETE FROM public.ledger_entries WHERE user_id=v_wallet AND reference=v_ref AND source_category='WITHDRAWAL' AND metadata->>'approval_request_id'=r.id::text;
    v_after:=public.get_effective_wallet_balance(v_wallet);
    IF abs((v_after-v_before)-v_restored)>0.001 THEN RAISE EXCEPTION 'Wallet restoration did not match principal and fee'; END IF;
    PERFORM public.gosentepay_reverse_payout(p_reference,'Confirmed failed withdrawal');
  END IF;

  UPDATE public.approval_requests SET
    payout_status=CASE WHEN p_outcome='failed' THEN 'failed' ELSE 'sent' END,
    payout_error=CASE WHEN p_outcome='failed' THEN 'GosentePay confirmed the transfer failed. Wallet principal and service charge restored; Finance may retry.' ELSE NULL END,
    payout_ref=CASE WHEN p_outcome='failed' THEN NULL ELSE p_reference END,
    payout_completed_at=CASE WHEN p_outcome='successful' THEN now() ELSE NULL END,
    details=COALESCE(r.details,'{}'::jsonb)||jsonb_build_object(
      'payout_verification',jsonb_build_object('status',p_outcome,'reference',p_reference,'checked_at',now(),'wallet_restored',v_restored),
      'total_deducted',CASE WHEN p_outcome='failed' THEN 0 ELSE r.amount+COALESCE(v_expected_fee,0) END
    ),updated_at=now()
  WHERE id=r.id AND payout_ref=p_reference;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES('WITHDRAWAL_PROVIDER_RECONCILED','approval_requests',r.id::text,
    jsonb_build_object('reference',p_reference,'outcome',p_outcome,'amount',r.amount,'wallet_restored',v_restored,'wallet_ledger_reference',v_ref,'wallet_service_charge',v_expected_fee,'removed_ledger_entries',COALESCE(v_rows,'[]'::jsonb),'provider_evidence',p_evidence),
    'Provider-confirmed payout outcome; no payout resubmitted','system','Finance');
  RETURN jsonb_build_object('ok',true,'outcome',p_outcome,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) TO service_role;