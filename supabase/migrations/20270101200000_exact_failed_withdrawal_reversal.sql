-- Reverse a refused secured withdrawal using its actual journal legs.
-- This migration changes logic only; it does not restore any historical wallet or initiate a payout.
CREATE OR REPLACE FUNCTION public.approval_withdrawal_restore_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r record;
BEGIN
  IF NOT (((OLD.reference LIKE 'WD-APPROVAL-%' OR OLD.reference LIKE 'FIN-WD-%')
           AND OLD.source_category='WITHDRAWAL')
          OR coalesce(OLD.metadata->>'withdrawal_charge_atomic','false')='true')
  THEN RETURN OLD; END IF;

  -- Lending-pool transfers are generated without a ledger_entry_id. Match only the
  -- original, exact reference and the generated funding direction/counter pairs.
  -- Refuse ambiguous partial reversals rather than crediting an account twice.
  FOR r IN
    SELECT e.* FROM public.treasury_account_entries e
    WHERE e.ledger_entry_id=OLD.id OR (
      e.ledger_entry_id IS NULL AND e.reference=OLD.reference
      AND e.metadata->>'lending_pool'='true'
      AND (
        (e.account_code IN ('user_wallets','invest_earn') AND e.direction='debit' AND e.counter_account='loans_overdrafts')
        OR (e.account_code='loans_overdrafts' AND e.direction='credit' AND e.counter_account IN ('user_wallets','invest_earn'))
      )
    )
    ORDER BY CASE e.direction WHEN 'debit' THEN 0 ELSE 1 END, e.created_at,e.id
  LOOP
    IF EXISTS (SELECT 1 FROM public.treasury_account_entries x
               WHERE x.reference='RESTORE-'||r.id::text
                 OR x.metadata->>'reversed_entry_id'=r.id::text) THEN
      RAISE EXCEPTION 'Original withdrawal accounting already has a reversal; reconcile before continuing';
    END IF;
    -- The lending_pool flag is set only for an exact inverse of a persisted
    -- original entry in this trigger. It suppresses new funding/repayment
    -- automation for that inverse; normal lending restrictions stay unchanged.
    PERFORM public.treasury_account_post(
      r.account_code, CASE WHEN r.direction='debit' THEN 'credit' ELSE 'debit' END,
      r.amount,r.counter_account,'RESTORE-'||r.id::text,NULL,
      r.related_user_email,r.related_user_name,
      'Failed withdrawal returned: '||coalesce(r.description,''),'system',
      jsonb_build_object('reversed_entry_id',r.id,'withdrawal_ledger_id',OLD.id,'lending_pool',true)
    );
  END LOOP;

  IF OLD.source_category='WITHDRAWAL' THEN
    DELETE FROM public.ledger_entries
    WHERE reference=OLD.reference||'-FEE' AND user_id=OLD.user_id
      AND coalesce(metadata->>'withdrawal_charge_atomic','false')='true';
  END IF;
  RETURN OLD;
END $$;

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
  -- The original debit is stronger evidence than a failed status or zero cached total.
  -- Lock the request above so concurrent retries cannot create a second attempt.
  IF EXISTS (
    SELECT 1 FROM public.ledger_entries l
    WHERE l.user_id=v_wallet
      AND l.source_category IN ('WITHDRAWAL','WITHDRAW_FEE')
      AND (l.metadata->>'approval_request_id'=r.id::text
        OR l.reference='WD-APPROVAL-'||r.id::text
        OR l.reference LIKE 'WD-APPROVAL-'||r.id::text||'-%')
      AND (r.payout_status IN ('failed','uncertain')
        OR l.reference NOT IN (v_ledger_reference,v_ledger_reference||'-FEE'))
  ) THEN
    RAISE EXCEPTION 'Previous withdrawal funds are still secured; Finance must reconcile the original attempt before retrying';
  END IF;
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
    details=(COALESCE(r.details,'{}'::jsonb)-'payout_verification'-'wallet_restoration_pending')||jsonb_build_object(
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

