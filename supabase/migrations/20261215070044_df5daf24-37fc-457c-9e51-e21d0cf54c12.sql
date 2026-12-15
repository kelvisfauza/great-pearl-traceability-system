ALTER TABLE public.admin_approval_codes
  ADD COLUMN IF NOT EXISTS payout_reference text,
  ADD COLUMN IF NOT EXISTS payout_status text,
  ADD COLUMN IF NOT EXISTS payout_error text,
  ADD COLUMN IF NOT EXISTS ledger_reference text;

ALTER TABLE public.instant_withdrawals
  ADD COLUMN IF NOT EXISTS provider_outcome text,
  ADD COLUMN IF NOT EXISTS provider_evidence jsonb,
  ADD COLUMN IF NOT EXISTS wallet_restored numeric;

CREATE OR REPLACE FUNCTION public.secure_wallet_withdrawal(
  p_user_id text,
  p_amount numeric,
  p_provider text,
  p_provider_reference text,
  p_ledger_reference text,
  p_actor text,
  p_description text,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  v_fee numeric;
  v_balance numeric;
  v_available numeric;
  v_email text;
  v_existing public.ledger_entries%ROWTYPE;
  v_principal_id uuid;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Invalid withdrawal amount'; END IF;
  IF nullif(p_user_id,'') IS NULL OR nullif(p_provider_reference,'') IS NULL OR nullif(p_ledger_reference,'') IS NULL THEN
    RAISE EXCEPTION 'Wallet owner and unique attempt references are required';
  END IF;
  IF p_provider NOT IN ('gosente','yo','cash','bank') THEN RAISE EXCEPTION 'Invalid withdrawal provider'; END IF;
  v_fee := public.withdrawal_service_charge(p_amount);
  PERFORM pg_advisory_xact_lock(hashtext('wallet_withdrawal:'||p_user_id));

  SELECT * INTO v_existing FROM public.ledger_entries WHERE reference=p_ledger_reference FOR UPDATE;
  IF FOUND THEN
    IF v_existing.user_id IS DISTINCT FROM p_user_id OR v_existing.amount IS DISTINCT FROM -p_amount
       OR v_existing.source_category IS DISTINCT FROM 'WITHDRAWAL'
       OR v_existing.metadata->>'payout_reference' IS DISTINCT FROM p_provider_reference THEN
      RAISE EXCEPTION 'Saved wallet debit does not match this payout attempt';
    END IF;
    IF v_fee > 0 AND NOT EXISTS (
      SELECT 1 FROM public.ledger_entries WHERE reference=p_ledger_reference||'-FEE' AND user_id=p_user_id AND amount=-v_fee
    ) THEN RAISE EXCEPTION 'Saved withdrawal service charge is missing'; END IF;
    RETURN jsonb_build_object('ok',true,'existing',true,'ledger_reference',p_ledger_reference,'service_fee',v_fee,'total_deducted',p_amount+v_fee);
  END IF;

  v_balance := public.get_spendable_wallet_balance(p_user_id);
  SELECT email INTO v_email FROM public.employees WHERE auth_user_id::text=p_user_id OR email=p_user_id LIMIT 1;
  IF v_email IS NOT NULL THEN
    SELECT available_balance INTO v_available FROM public.get_user_balance_safe(v_email) LIMIT 1;
    IF v_available IS NOT NULL THEN v_balance := LEAST(v_balance,v_available); END IF;
  END IF;
  IF COALESCE(v_balance,0) < p_amount+v_fee THEN
    RAISE EXCEPTION 'INSUFFICIENT_WALLET_FUNDS: Wallet has UGX % available but this payout needs UGX % including the service charge. No provider request was sent.',
      to_char(COALESCE(v_balance,0),'FM999,999,999,990'),to_char(p_amount+v_fee,'FM999,999,999,990');
  END IF;

  INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
  VALUES(
    p_user_id,'WITHDRAWAL',-p_amount,p_ledger_reference,'WITHDRAWAL',
    COALESCE(p_metadata,'{}'::jsonb) - 'bypass_treasury_accounts' - 'bypass_treasury_check'
      || jsonb_build_object(
        'description',COALESCE(p_description,'Wallet withdrawal'),
        'provider',p_provider,
        'payout_reference',p_provider_reference,
        'released_by',p_actor,
        'wallet_secured_before_send',true
      )
  ) RETURNING id INTO v_principal_id;

  IF v_principal_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ledger_entries WHERE id=v_principal_id AND user_id=p_user_id AND amount=-p_amount AND reference=p_ledger_reference
  ) THEN RAISE EXCEPTION 'Wallet principal was not secured'; END IF;
  IF v_fee > 0 AND NOT EXISTS (
    SELECT 1 FROM public.ledger_entries WHERE reference=p_ledger_reference||'-FEE' AND user_id=p_user_id AND amount=-v_fee
  ) THEN RAISE EXCEPTION 'Wallet service charge was not secured'; END IF;

  RETURN jsonb_build_object('ok',true,'existing',false,'ledger_id',v_principal_id,'ledger_reference',p_ledger_reference,'service_fee',v_fee,'total_deducted',p_amount+v_fee);
END $$;
REVOKE ALL ON FUNCTION public.secure_wallet_withdrawal(text,numeric,text,text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.secure_wallet_withdrawal(text,numeric,text,text,text,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.release_secured_wallet_withdrawal(
  p_ledger_reference text,
  p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  v_principal public.ledger_entries%ROWTYPE;
  v_rows jsonb;
  v_restored numeric:=0;
  v_before numeric;
  v_after numeric;
BEGIN
  SELECT * INTO v_principal FROM public.ledger_entries
  WHERE reference=p_ledger_reference AND source_category='WITHDRAWAL' AND entry_type='WITHDRAWAL' FOR UPDATE;
  IF NOT FOUND THEN
    IF EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference=p_ledger_reference||'-FEE') THEN
      RAISE EXCEPTION 'Unmatched withdrawal service charge needs review';
    END IF;
    RETURN jsonb_build_object('ok',true,'already_released',true,'restored',0);
  END IF;
  v_before := public.get_effective_wallet_balance(v_principal.user_id);
  SELECT jsonb_agg(to_jsonb(l)),COALESCE(-sum(l.amount),0) INTO v_rows,v_restored
  FROM public.ledger_entries l
  WHERE l.user_id=v_principal.user_id AND (l.reference=p_ledger_reference OR l.reference=p_ledger_reference||'-FEE');
  DELETE FROM public.ledger_entries WHERE id=v_principal.id;
  v_after := public.get_effective_wallet_balance(v_principal.user_id);
  IF abs((v_after-v_before)-v_restored)>0.001 THEN RAISE EXCEPTION 'Wallet restoration did not match principal and fee'; END IF;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES('WALLET_ATTEMPT_RELEASED','ledger_entries',p_ledger_reference,
    jsonb_build_object('restored',v_restored,'removed_ledger_entries',COALESCE(v_rows,'[]'::jsonb)),
    left(COALESCE(p_reason,'Confirmed unsuccessful attempt; no payout resent'),500),'system','Finance');
  RETURN jsonb_build_object('ok',true,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION public.release_secured_wallet_withdrawal(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_secured_wallet_withdrawal(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.prepare_approval_withdrawal(
  p_request_id uuid,
  p_provider text,
  p_provider_reference text,
  p_phone text,
  p_actor_email text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  r public.approval_requests%ROWTYPE;
  v_wallet text;
  v_ledger_reference text;
  v_secured jsonb;
BEGIN
  SELECT * INTO r FROM public.approval_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF lower(COALESCE(r.status,''))<>'approved' THEN RAISE EXCEPTION 'Request is not fully approved yet'; END IF;
  IF NOT (lower(COALESCE(r.type,''))='withdrawal request' OR lower(COALESCE(r.details->>'request_type',''))='withdrawal') THEN
    RAISE EXCEPTION 'Only wallet withdrawals use this preparation';
  END IF;
  IF r.payout_status IN ('sent','cash_disbursed') OR (r.payout_status IN ('processing','uncertain') AND r.payout_ref IS DISTINCT FROM p_provider_reference) THEN
    RAISE EXCEPTION 'Payout is already in progress or completed; do not retry it';
  END IF;
  IF EXISTS(SELECT 1 FROM public.partial_payments WHERE source_type='expense' AND source_id=p_request_id::text AND paid_amount>0) THEN
    RAISE EXCEPTION 'Part-paid withdrawals need the balance-payment workflow';
  END IF;
  v_wallet := r.details->>'user_id';
  IF nullif(v_wallet,'') IS NULL THEN RAISE EXCEPTION 'Withdrawal has no wallet owner'; END IF;
  v_ledger_reference := 'WD-APPROVAL-'||r.id::text||'-'||p_provider_reference;
  v_secured := public.secure_wallet_withdrawal(
    v_wallet,r.amount,p_provider,p_provider_reference,v_ledger_reference,p_actor_email,
    'Withdrawal released by Finance ('||COALESCE(r.details->>'ref',r.id::text)||')',
    jsonb_build_object(
      'approval_request_id',r.id,
      'provider',p_provider,
      'payout_reference',p_provider_reference,
      'type',CASE WHEN p_provider IN ('cash','bank') THEN p_provider||'_payout' ELSE 'wallet_withdrawal' END
    )
  );
  UPDATE public.approval_requests SET
    payout_status='processing',payout_provider=p_provider,payout_ref=p_provider_reference,
    payout_phone=nullif(p_phone,''),payout_attempted_at=now(),payout_error=NULL,payout_completed_at=NULL,
    payment_method=CASE WHEN p_provider='cash' THEN 'cash' WHEN p_provider='bank' THEN 'bank' ELSE 'mobile_money' END,
    details=(COALESCE(r.details,'{}'::jsonb)-'payout_verification')||jsonb_build_object(
      'service_fee',(v_secured->>'service_fee')::numeric,
      'total_deducted',(v_secured->>'total_deducted')::numeric,
      'wallet_ledger_reference',v_ledger_reference,
      'active_payout_reference',p_provider_reference
    ),updated_at=now()
  WHERE id=r.id;
  RETURN v_secured||jsonb_build_object('provider_reference',p_provider_reference);
END $$;
REVOKE ALL ON FUNCTION public.prepare_approval_withdrawal(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_approval_withdrawal(uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.approval_withdrawal_fee_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_fee numeric; v_ref text; v_id uuid;
BEGIN
  IF NEW.entry_type<>'WITHDRAWAL' OR NEW.amount>=0 OR NOT (NEW.reference LIKE 'WD-APPROVAL-%' OR NEW.reference LIKE 'FIN-WD-%') OR NEW.source_category<>'WITHDRAWAL' THEN RETURN NEW; END IF;
  v_fee:=public.withdrawal_service_charge(abs(NEW.amount)); v_ref:=NEW.reference||'-FEE';
  IF v_fee>0 THEN
    INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
    VALUES(NEW.user_id,'FEE',-v_fee,v_ref,'WITHDRAW_FEE',jsonb_build_object(
      'type','withdraw_service_fee','approval_request_id',NEW.metadata->>'approval_request_id',
      'withdrawal_ledger_id',NEW.id,'withdrawal_charge_atomic',true,
      'description','Withdrawal service charge: UGX '||v_fee::text,
      'released_by',NEW.metadata->>'released_by',
      'payout_reference',NEW.metadata->>'payout_reference',
      'provider',NEW.metadata->>'provider'
    )) RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Withdrawal service charge could not be recorded'; END IF;
  END IF;
  RETURN NEW;
END $$;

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
    IF v_ref IS NULL OR NOT EXISTS(SELECT 1 FROM public.ledger_entries l WHERE l.user_id=v_wallet AND l.reference=v_ref AND l.amount=-r.amount)
       OR (v_fee>0 AND NOT EXISTS(SELECT 1 FROM public.ledger_entries l WHERE l.user_id=v_wallet AND l.reference=v_ref||'-FEE' AND l.amount=-v_fee)) THEN
      PERFORM public.treasury_raise_alert('user_wallets',r.amount+v_fee,p_reference,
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
      'total_deducted',CASE WHEN p_outcome='failed' THEN 0 ELSE r.amount+v_fee END
    ),updated_at=now()
  WHERE id=r.id AND payout_ref=p_reference;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES('WITHDRAWAL_PROVIDER_RECONCILED','approval_requests',r.id::text,
    jsonb_build_object('reference',p_reference,'outcome',p_outcome,'amount',r.amount,'wallet_restored',v_restored,'wallet_ledger_reference',v_ref,'removed_ledger_entries',COALESCE(v_rows,'[]'::jsonb),'provider_evidence',p_evidence),
    'Provider-confirmed payout outcome; no payout resubmitted','system','Finance');
  RETURN jsonb_build_object('ok',true,'outcome',p_outcome,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION payout_reconciliation_private.reconcile_withdrawal(uuid,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.assert_instant_withdrawal_secured(p_instant_id uuid,p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE iw public.instant_withdrawals%ROWTYPE; v_fee numeric;
BEGIN
  SELECT * INTO iw FROM public.instant_withdrawals WHERE id=p_instant_id FOR UPDATE;
  IF NOT FOUND OR iw.payout_ref IS DISTINCT FROM p_reference THEN RAISE EXCEPTION 'Instant withdrawal reference changed'; END IF;
  IF iw.payout_status<>'pending_finance' THEN RAISE EXCEPTION 'Instant withdrawal is not ready for Finance release'; END IF;
  IF iw.ledger_reference IS NULL OR NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference=iw.ledger_reference AND user_id=iw.user_id AND amount=-iw.amount) THEN
    RAISE EXCEPTION 'Wallet principal is not secured; no provider request was sent';
  END IF;
  v_fee:=public.withdrawal_service_charge(iw.amount);
  IF v_fee>0 AND NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE reference='WD-FEE-'||iw.id::text AND user_id=iw.user_id AND amount=-v_fee) THEN
    RAISE EXCEPTION 'Wallet service charge is not secured; no provider request was sent';
  END IF;
  RETURN jsonb_build_object('ok',true,'amount',iw.amount,'service_fee',v_fee,'ledger_reference',iw.ledger_reference);
END $$;
REVOKE ALL ON FUNCTION public.assert_instant_withdrawal_secured(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_instant_withdrawal_secured(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.reconcile_instant_withdrawal(p_instant_id uuid,p_reference text,p_outcome text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  iw public.instant_withdrawals%ROWTYPE;
  v_principal public.ledger_entries%ROWTYPE;
  v_fee_entry public.ledger_entries%ROWTYPE;
  v_fee numeric;
  v_restored numeric:=0;
  v_refund_ref text;
BEGIN
  SELECT * INTO iw FROM public.instant_withdrawals WHERE id=p_instant_id FOR UPDATE;
  IF NOT FOUND OR iw.payout_ref IS DISTINCT FROM p_reference THEN RAISE EXCEPTION 'Instant withdrawal payment reference changed'; END IF;
  IF p_outcome NOT IN ('successful','failed') THEN RAISE EXCEPTION 'Final provider outcome required'; END IF;
  IF iw.provider_outcome=p_outcome AND iw.payout_status IN ('success','failed') THEN
    RETURN jsonb_build_object('ok',true,'already_reconciled',true,'restored',COALESCE(iw.wallet_restored,0));
  END IF;
  v_fee:=public.withdrawal_service_charge(iw.amount);
  SELECT * INTO v_principal FROM public.ledger_entries WHERE reference=iw.ledger_reference AND user_id=iw.user_id FOR UPDATE;
  SELECT * INTO v_fee_entry FROM public.ledger_entries WHERE reference='WD-FEE-'||iw.id::text AND user_id=iw.user_id FOR UPDATE;

  IF p_outcome='successful' THEN
    IF v_principal.id IS NULL OR v_principal.amount IS DISTINCT FROM -iw.amount OR (v_fee>0 AND (v_fee_entry.id IS NULL OR v_fee_entry.amount IS DISTINCT FROM -v_fee)) THEN
      PERFORM public.treasury_raise_alert('user_wallets',iw.amount+v_fee,p_reference,
        'Successful instant withdrawal '||p_reference||' is missing its exact wallet principal or service charge. Do not retry; review the saved accounting.',
        jsonb_build_object('source_table','instant_withdrawals','source_id',iw.id,'provider_reference',p_reference,'integrity','successful_wallet_debit_missing'));
      RETURN jsonb_build_object('ok',false,'error','Successful instant payout is missing its exact wallet debit');
    END IF;
    UPDATE public.instant_withdrawals SET payout_status='success',provider_outcome='successful',provider_evidence=p_evidence,completed_at=now(),wallet_restored=0,last_error=NULL WHERE id=iw.id;
  ELSE
    IF EXISTS(SELECT 1 FROM public.partial_payments WHERE source_type='withdrawal' AND source_id=iw.id::text AND paid_amount>0) THEN RAISE EXCEPTION 'Part-paid instant withdrawals need separate reconciliation'; END IF;
    IF v_principal.id IS NOT NULL THEN
      v_refund_ref:='REFUND-'||v_principal.reference;
      IF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE user_id=iw.user_id AND amount=iw.amount AND (reference=v_refund_ref OR reference='REFUND-EXPIRED-'||v_principal.reference OR (metadata->>'instant_withdrawal_id'=iw.id::text AND metadata->>'type'='instant_withdrawal_refund'))) THEN
        INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
        VALUES(iw.user_id,'DEPOSIT',iw.amount,v_refund_ref,'REFUND',jsonb_build_object(
          'type','instant_withdrawal_refund','original_ref',p_reference,'instant_withdrawal_id',iw.id,
          'description','Confirmed unsuccessful instant withdrawal — principal returned','provider_evidence',p_evidence));
        v_restored:=v_restored+iw.amount;
      END IF;
    ELSIF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE user_id=iw.user_id AND amount=iw.amount AND metadata->>'instant_withdrawal_id'=iw.id::text AND metadata->>'type'='instant_withdrawal_refund') THEN
      RAISE EXCEPTION 'Instant withdrawal principal and prior refund are both missing';
    END IF;
    IF v_fee>0 THEN
      IF v_fee_entry.id IS NOT NULL THEN
        IF v_fee_entry.amount IS DISTINCT FROM -v_fee THEN RAISE EXCEPTION 'Instant withdrawal service charge does not match'; END IF;
        v_refund_ref:='REFUND-WD-FEE-'||iw.id::text;
        IF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE user_id=iw.user_id AND amount=v_fee AND (reference=v_refund_ref OR reference='REFUND-EXPIRED-FEE-'||iw.id::text OR (metadata->>'instant_withdrawal_id'=iw.id::text AND metadata->>'type' LIKE '%fee_refund%'))) THEN
          INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
          VALUES(iw.user_id,'DEPOSIT',v_fee,v_refund_ref,'REFUND',jsonb_build_object(
            'type','withdrawal_fee_refund','original_ref',p_reference,'instant_withdrawal_id',iw.id,
            'description','Confirmed unsuccessful instant withdrawal — service charge returned','provider_evidence',p_evidence));
          v_restored:=v_restored+v_fee;
        END IF;
      ELSIF NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE user_id=iw.user_id AND amount=v_fee AND metadata->>'instant_withdrawal_id'=iw.id::text AND metadata->>'type' LIKE '%fee_refund%') THEN
        RAISE EXCEPTION 'Instant withdrawal service charge and prior refund are both missing';
      END IF;
    END IF;
    UPDATE public.instant_withdrawals SET payout_status='failed',provider_outcome='failed',provider_evidence=p_evidence,completed_at=now(),wallet_restored=v_restored,last_error=COALESCE(p_evidence->>'reason',p_evidence->>'statusMessage','Provider confirmed failure') WHERE id=iw.id;
    IF iw.payment_provider='gosente' AND COALESCE((p_evidence->>'pre_send')::boolean,false)=false THEN
      PERFORM public.gosentepay_reverse_payout(p_reference,'Confirmed failed instant withdrawal');
    END IF;
  END IF;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
  VALUES('INSTANT_WITHDRAWAL_PROVIDER_RECONCILED','instant_withdrawals',iw.id::text,
    jsonb_build_object('reference',p_reference,'outcome',p_outcome,'amount',iw.amount,'wallet_restored',v_restored,'provider_evidence',p_evidence),
    'Matching final outcome reconciled without another payout','system','Finance');
  RETURN jsonb_build_object('ok',true,'outcome',p_outcome,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION public.reconcile_instant_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_instant_withdrawal(uuid,text,text,jsonb) TO service_role;

NOTIFY pgrst,'reload schema';