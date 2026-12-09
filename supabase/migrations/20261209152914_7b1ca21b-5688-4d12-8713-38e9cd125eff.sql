CREATE TABLE IF NOT EXISTS grn_settlement_private.payment_voucher_counter (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), last_number int NOT NULL DEFAULT 0);
INSERT INTO grn_settlement_private.payment_voucher_counter (id,last_number) VALUES (1,0) ON CONFLICT DO NOTHING;
REVOKE ALL ON grn_settlement_private.payment_voucher_counter FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION grn_settlement_private.next_payment_voucher() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE n int;
BEGIN
  UPDATE grn_settlement_private.payment_voucher_counter SET last_number=last_number+1 WHERE id=1 RETURNING last_number INTO n;
  RETURN 'PV-'||lpad(n::text,4,'0');
END $f$;
REVOKE ALL ON FUNCTION grn_settlement_private.next_payment_voucher() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION grn_settlement_private.post_grn_cash_settlement(p_lot_id uuid, p_expected_amount numeric, p_method text, p_settlement_date date, p_voucher_ref text, p_idempotency_key text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_lot finance_coffee_lots%ROWTYPE; v_pay supplier_payments%ROWTYPE;
  v_actor text; v_amount numeric; v_cash finance_cash_balance%ROWTYPE; v_after numeric;
  v_method text := upper(coalesce(p_method,''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_process_finance() THEN
    RETURN jsonb_build_object('ok',false,'code','NOT_AUTHORIZED','error','Only Finance can record GRN payments.');
  END IF;
  IF v_method NOT IN ('CASH','BANK','MOBILE_MONEY') THEN
    RETURN jsonb_build_object('ok',false,'code','INVALID_METHOD','error','Choose a valid payment method.');
  END IF;
  IF p_settlement_date IS NULL OR p_settlement_date > (now() AT TIME ZONE 'Africa/Kampala')::date THEN
    RETURN jsonb_build_object('ok',false,'code','INVALID_DATE','error','Enter the actual settlement date (not in the future).');
  END IF;
  IF length(btrim(coalesce(p_voucher_ref,''))) = 1 THEN
    RETURN jsonb_build_object('ok',false,'code','VOUCHER_REQUIRED','error','Enter a full voucher number, or leave it blank to issue one.');
  END IF;
  IF length(coalesce(p_idempotency_key,'')) < 8 THEN
    RETURN jsonb_build_object('ok',false,'code','INVALID_KEY','error','Missing request key. Refresh and try again.');
  END IF;

  SELECT coalesce(e.name, u.email) INTO v_actor FROM auth.users u
    LEFT JOIN employees e ON lower(e.email)=lower(u.email) WHERE u.id = auth.uid();

  SELECT * INTO v_lot FROM finance_coffee_lots WHERE id = p_lot_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','NOT_FOUND','error','GRN lot not found.'); END IF;

  SELECT * INTO v_pay FROM supplier_payments
    WHERE provider_name='grn_qr_settlement' AND transaction_id = p_idempotency_key;
  IF FOUND THEN
    IF v_pay.lot_id <> p_lot_id THEN RETURN jsonb_build_object('ok',false,'code','KEY_REUSED','error','Request key belongs to another GRN.'); END IF;
    RETURN jsonb_build_object('ok',true,'replayed',true,'payment',to_jsonb(v_pay),'lot',to_jsonb(v_lot));
  END IF;

  IF upper(coalesce(v_lot.payment_status,'')) IN ('FULLY_PAID','PAID')
     OR v_lot.finance_status::text = 'PAID'
     OR EXISTS (SELECT 1 FROM supplier_payments WHERE lot_id = p_lot_id) THEN
    RETURN jsonb_build_object('ok',false,'code','ALREADY_SETTLED','error','This GRN already has a recorded payment. Nothing was posted; ask Finance to reconcile it.');
  END IF;
  IF coalesce(v_lot.amount_paid_ugx,0) > 0 OR coalesce(v_lot.advance_recovered_ugx,0) > 0
     OR upper(coalesce(v_lot.payment_status,'')) = 'PARTIALLY_PAID' THEN
    RETURN jsonb_build_object('ok',false,'code','PARTIALLY_PAID','error','This GRN is part-paid. Use the part-payment screen for the balance.');
  END IF;
  v_amount := coalesce(v_lot.total_amount_ugx,0);
  IF v_amount <= 0 OR p_expected_amount IS NULL OR p_expected_amount <> v_amount THEN
    RETURN jsonb_build_object('ok',false,'code','AMOUNT_MISMATCH','error','The saved GRN amount changed. Refresh before paying.');
  END IF;

  IF btrim(coalesce(p_voucher_ref,'')) = '' THEN
    p_voucher_ref := grn_settlement_private.next_payment_voucher();
  END IF;

  INSERT INTO supplier_payments (lot_id, supplier_id, method, status, requested_by, approved_by, approved_at,
      gross_payable_ugx, amount_paid_ugx, reference, notes, payment_date, provider_name, transaction_id, processed_at)
    VALUES (p_lot_id, v_lot.supplier_id, v_method::payment_method, 'POSTED', v_actor, v_actor, now(),
      v_amount, v_amount, btrim(p_voucher_ref), p_notes, p_settlement_date, 'grn_qr_settlement', p_idempotency_key, now())
    RETURNING * INTO v_pay;

  UPDATE finance_coffee_lots SET finance_status='PAID', payment_status='FULLY_PAID',
      amount_paid_ugx=v_amount,
      finance_notes=coalesce(p_notes, 'Paid via '||v_method||' (QR scan), voucher '||btrim(p_voucher_ref)), updated_at=now()
    WHERE id = p_lot_id RETURNING * INTO v_lot;

  IF v_method = 'CASH' THEN
    SELECT * INTO v_cash FROM finance_cash_balance ORDER BY created_at LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CASH_BALANCE_MISSING'; END IF;
    v_after := v_cash.current_balance - v_amount;
    UPDATE finance_cash_balance SET current_balance=v_after, last_updated=now(), updated_by=v_actor WHERE id=v_cash.id;
    INSERT INTO finance_cash_transactions (transaction_type, amount, balance_after, reference, notes, created_by, status, confirmed_by, confirmed_at, approval_role)
      VALUES ('outbound', v_amount, v_after, btrim(p_voucher_ref),
        'Supplier payment (GRN QR) '||coalesce(v_lot.batch_number,v_lot.grn_number,p_lot_id::text)||' settled '||p_settlement_date,
        v_actor, 'confirmed', v_actor, now(), 'finance');
  END IF;

  INSERT INTO audit_logs (action, table_name, record_id, performed_by, department, reason, record_data)
    VALUES ('SUPPLIER_PAYMENT_QR','finance_coffee_lots',p_lot_id::text,v_actor,'Finance',
      'Recorded '||v_method||' settlement '||v_amount||' (GRN QR)',
      jsonb_build_object('payment_id',v_pay.id,'amount',v_amount,'method',v_method,'settlement_date',p_settlement_date,
        'voucher',btrim(p_voucher_ref),'batch',v_lot.batch_number,'idempotency_key',p_idempotency_key));

  RETURN jsonb_build_object('ok',true,'replayed',false,'payment',to_jsonb(v_pay),'lot',to_jsonb(v_lot));
END $function$;