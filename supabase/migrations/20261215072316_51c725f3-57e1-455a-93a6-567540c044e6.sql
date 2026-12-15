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
  SELECT * INTO v_principal FROM public.ledger_entries WHERE reference=iw.ledger_reference AND user_id=iw.user_id FOR UPDATE;
  SELECT * INTO v_fee_entry FROM public.ledger_entries WHERE reference='WD-FEE-'||iw.id::text AND user_id=iw.user_id FOR UPDATE;
  -- Use the service-charge rule in force when this debit was recorded.
  v_fee:=CASE
    WHEN COALESCE(v_principal.created_at,iw.created_at) < timestamptz '2026-11-07 11:18:24+00' THEN 0
    WHEN COALESCE(v_principal.created_at,iw.created_at) < timestamptz '2026-11-16 06:58:22+00' THEN
      CASE WHEN iw.amount<500 THEN 0 WHEN iw.amount<=60000 THEN 1100 WHEN iw.amount<=500000 THEN 1700 WHEN iw.amount<=1000000 THEN 2500 ELSE 2900 END
    ELSE public.withdrawal_service_charge(iw.amount)
  END;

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
    jsonb_build_object('reference',p_reference,'outcome',p_outcome,'amount',iw.amount,'wallet_service_charge',v_fee,'wallet_restored',v_restored,'provider_evidence',p_evidence),
    'Matching final outcome reconciled without another payout','system','Finance');
  RETURN jsonb_build_object('ok',true,'outcome',p_outcome,'restored',v_restored);
END $$;
REVOKE ALL ON FUNCTION public.reconcile_instant_withdrawal(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_instant_withdrawal(uuid,text,text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';