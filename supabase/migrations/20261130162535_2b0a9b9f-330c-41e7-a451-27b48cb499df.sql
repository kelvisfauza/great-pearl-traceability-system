CREATE SCHEMA IF NOT EXISTS wallet_reversal_private;
REVOKE ALL ON SCHEMA wallet_reversal_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA wallet_reversal_private TO service_role;

CREATE OR REPLACE FUNCTION wallet_reversal_private.execute(
  p_request_id uuid,
  p_ledger_entry_id uuid,
  p_reason text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_admin_email text;
  v_request public.transfer_reversal_requests%rowtype;
  v_entry public.ledger_entries%rowtype;
  v_tx_id text;
  v_sender_id text;
  v_receiver_id text;
  v_sender_name text;
  v_receiver_name text;
  v_sender_email text;
  v_receiver_email text;
  v_sender_phone text;
  v_receiver_phone text;
  v_amount numeric;
  v_balance numeric;
  v_refund numeric;
  v_remainder numeric;
  v_partial boolean;
  v_ref text;
  v_initiated_by text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT e.email INTO v_admin_email
  FROM public.employees e
  WHERE e.auth_user_id = auth.uid()
    AND e.status = 'Active'
    AND COALESCE(e.disabled, false) = false
    AND e.role IN ('Administrator', 'Super Admin')
  LIMIT 1;
  IF v_admin_email IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  IF (p_request_id IS NULL) = (p_ledger_entry_id IS NULL) THEN
    RETURN json_build_object('success', false, 'error', 'Choose one saved transfer or reversal request');
  END IF;
  IF p_reason IS NOT NULL AND length(trim(p_reason)) > 1000 THEN
    RETURN json_build_object('success', false, 'error', 'Reason must not exceed 1,000 characters');
  END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_request FROM public.transfer_reversal_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
      RETURN json_build_object('success', false, 'error', 'Reversal request not found');
    END IF;
    IF v_request.status <> 'pending' THEN
      RETURN json_build_object('success', false, 'error', 'Request already ' || v_request.status);
    END IF;
    SELECT * INTO v_entry FROM public.ledger_entries WHERE id = v_request.ledger_entry_id FOR UPDATE;
    IF NOT FOUND THEN
      RETURN json_build_object('success', false, 'error', 'Original transfer could not be found');
    END IF;
    v_tx_id := v_request.tx_id;
    v_sender_id := v_request.sender_user_id;
    v_receiver_id := v_request.receiver_user_id;
    v_sender_name := v_request.sender_name;
    v_receiver_name := v_request.receiver_name;
    v_sender_email := v_request.sender_email;
    v_receiver_email := v_request.receiver_email;
    v_amount := v_request.amount;
    v_initiated_by := 'sender';
  ELSE
    SELECT * INTO v_entry FROM public.ledger_entries WHERE id = p_ledger_entry_id FOR UPDATE;
    IF NOT FOUND THEN
      RETURN json_build_object('success', false, 'error', 'Transaction not found');
    END IF;
    IF COALESCE(v_entry.metadata->>'type', '') <> 'wallet_transfer' THEN
      RETURN json_build_object('success', false, 'error', 'Only wallet-to-wallet transfers can be reversed here');
    END IF;
    IF length(trim(COALESCE(p_reason, ''))) < 3 THEN
      RETURN json_build_object('success', false, 'error', 'Enter a reason for the reversal');
    END IF;
    v_tx_id := v_entry.metadata->>'tx_id';
    IF v_tx_id IS NULL OR v_tx_id = '' THEN
      RETURN json_build_object('success', false, 'error', 'Original transfer reference is missing');
    END IF;
    IF v_entry.amount < 0 THEN
      v_sender_id := v_entry.user_id;
      v_sender_email := v_entry.metadata->>'from_email';
      v_sender_name := v_entry.metadata->>'from_name';
      v_receiver_email := v_entry.metadata->>'to_email';
      v_receiver_name := v_entry.metadata->>'to_name';
      v_receiver_id := public.get_unified_user_id(v_receiver_email);
    ELSE
      v_receiver_id := v_entry.user_id;
      v_receiver_email := v_entry.metadata->>'to_email';
      v_receiver_name := v_entry.metadata->>'to_name';
      v_sender_email := v_entry.metadata->>'from_email';
      v_sender_name := v_entry.metadata->>'from_name';
      v_sender_id := public.get_unified_user_id(v_sender_email);
    END IF;
    v_amount := abs(v_entry.amount);
    v_initiated_by := 'admin';
  END IF;

  IF v_tx_id IS NULL OR v_tx_id = '' OR v_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Saved transfer details are incomplete');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('wallet-reversal:' || v_tx_id, 0));

  IF EXISTS (
    SELECT 1 FROM public.ledger_entries
    WHERE metadata->>'type' = 'transfer_reversal' AND metadata->>'original_tx_id' = v_tx_id
  ) OR EXISTS (
    SELECT 1 FROM public.ledger_entries
    WHERE metadata->>'type' = 'wallet_transfer' AND metadata->>'tx_id' = v_tx_id
      AND metadata->>'reversed' IN ('true', 'partial')
  ) THEN
    RETURN json_build_object('success', false, 'error', 'This transfer has already been reversed');
  END IF;

  IF v_sender_id IS NULL OR v_receiver_id IS NULL OR v_sender_id = v_receiver_id THEN
    RETURN json_build_object('success', false, 'error', 'Could not verify both wallet owners');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ledger_entries
    WHERE metadata->>'type' = 'wallet_transfer' AND metadata->>'tx_id' = v_tx_id
      AND user_id = v_sender_id AND amount = -v_amount
  ) OR NOT EXISTS (
    SELECT 1 FROM public.ledger_entries
    WHERE metadata->>'type' = 'wallet_transfer' AND metadata->>'tx_id' = v_tx_id
      AND user_id = v_receiver_id AND amount = v_amount
  ) THEN
    RETURN json_build_object('success', false, 'error', 'The two sides of the original transfer do not match');
  END IF;

  SELECT e.name, e.email, e.phone INTO v_sender_name, v_sender_email, v_sender_phone
  FROM public.employees e WHERE public.get_unified_user_id(e.email) = v_sender_id LIMIT 1;
  SELECT e.name, e.email, e.phone INTO v_receiver_name, v_receiver_email, v_receiver_phone
  FROM public.employees e WHERE public.get_unified_user_id(e.email) = v_receiver_id LIMIT 1;

  SELECT COALESCE(sum(le.amount), 0) INTO v_balance
  FROM public.ledger_entries le
  WHERE le.user_id = v_receiver_id
    AND le.entry_type IN ('LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');

  IF v_balance <= 0 THEN
    RETURN json_build_object(
      'success', false,
      'error', 'The receiver has no positive wallet balance, so nothing can be reversed yet. The request remains pending.',
      'receiver_balance', v_balance
    );
  END IF;
  v_refund := least(v_amount, v_balance);
  v_remainder := v_amount - v_refund;
  v_partial := v_remainder > 0;
  v_ref := 'REVERSAL-' || v_tx_id || '-' || substr(gen_random_uuid()::text, 1, 8);

  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES
    (v_sender_id, 'DEPOSIT', v_refund, v_ref || '-REFUND', 'REVERSAL', jsonb_build_object(
      'type', 'transfer_reversal', 'original_tx_id', v_tx_id, 'reversed_by', v_admin_email,
      'initiated_by', v_initiated_by, 'reason', COALESCE(p_reason, v_request.reason),
      'from_name', v_receiver_name, 'from_email', v_receiver_email,
      'is_partial', v_partial, 'refunded_amount', v_refund, 'pending_remainder', v_remainder,
      'description', CASE WHEN v_partial THEN 'Partial reversal refund' ELSE 'Transfer reversal refund' END
    )),
    (v_receiver_id, 'WITHDRAWAL', -v_refund, v_ref || '-DEBIT', 'REVERSAL', jsonb_build_object(
      'type', 'transfer_reversal', 'original_tx_id', v_tx_id, 'reversed_by', v_admin_email,
      'initiated_by', v_initiated_by, 'reason', COALESCE(p_reason, v_request.reason),
      'to_name', v_sender_name, 'to_email', v_sender_email,
      'is_partial', v_partial, 'deducted_amount', v_refund, 'pending_remainder', v_remainder,
      'description', CASE WHEN v_partial THEN 'Partial reversal deduction' ELSE 'Transfer reversal deduction' END
    ));

  UPDATE public.ledger_entries
  SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
    'reversed', CASE WHEN v_partial THEN 'partial' ELSE 'true' END,
    'reversed_by', v_admin_email, 'reversed_at', now()::text,
    'reversal_reason', COALESCE(p_reason, v_request.reason),
    'reversed_amount', v_refund, 'pending_remainder', v_remainder
  )
  WHERE metadata->>'type' = 'wallet_transfer' AND metadata->>'tx_id' = v_tx_id;

  IF p_request_id IS NOT NULL THEN
    UPDATE public.transfer_reversal_requests
    SET status = CASE WHEN v_partial THEN 'partial' ELSE 'approved' END,
        reviewed_at = now(), reviewed_by = v_admin_email,
        review_notes = COALESCE(p_reason, ''), reversed_amount = v_refund,
        pending_remainder = v_remainder, is_partial = v_partial
    WHERE id = p_request_id;
  ELSE
    UPDATE public.transfer_reversal_requests
    SET status = CASE WHEN v_partial THEN 'partial' ELSE 'approved' END,
        reviewed_at = now(), reviewed_by = v_admin_email, review_notes = p_reason,
        reversed_amount = v_refund, pending_remainder = v_remainder, is_partial = v_partial
    WHERE tx_id = v_tx_id AND status = 'pending';
  END IF;

  INSERT INTO public.audit_logs (action, performed_by, details)
  VALUES (
    'wallet_transfer_reversal', v_admin_email,
    jsonb_build_object('tx_id', v_tx_id, 'request_id', p_request_id, 'original_ledger_entry_id', v_entry.id,
      'amount', v_amount, 'refunded_amount', v_refund, 'pending_remainder', v_remainder,
      'is_partial', v_partial, 'reason', COALESCE(p_reason, v_request.reason))
  );

  INSERT INTO public.sms_notification_queue (recipient_phone, recipient_email, message, notification_type, reference_id)
  VALUES
    (COALESCE(v_sender_phone, ''), COALESCE(v_sender_email, ''),
      'Dear ' || COALESCE(v_sender_name, 'User') || ', UGX ' || trim(to_char(v_refund, '999,999,999')) ||
      ' has been returned to your wallet for transfer ' || v_tx_id ||
      CASE WHEN v_partial THEN '. UGX ' || trim(to_char(v_remainder, '999,999,999')) || ' remains outstanding.' ELSE '.' END ||
      ' Ref: ' || v_ref || ' - Great Agro Coffee',
      'transfer_reversal', NULL),
    (COALESCE(v_receiver_phone, ''), COALESCE(v_receiver_email, ''),
      'Dear ' || COALESCE(v_receiver_name, 'User') || ', UGX ' || trim(to_char(v_refund, '999,999,999')) ||
      ' has been deducted from your wallet to reverse transfer ' || v_tx_id ||
      CASE WHEN v_partial THEN '. UGX ' || trim(to_char(v_remainder, '999,999,999')) || ' remains outstanding.' ELSE '.' END ||
      ' Ref: ' || v_ref || ' - Great Agro Coffee',
      'transfer_reversal', NULL);

  RETURN json_build_object(
    'success', true, 'reversal_ref', v_ref, 'amount', v_amount,
    'refunded_amount', v_refund, 'pending_remainder', v_remainder, 'is_partial', v_partial,
    'sender_name', v_sender_name, 'receiver_name', v_receiver_name,
    'message', CASE WHEN v_partial THEN 'Partial reversal completed.' ELSE 'Full reversal completed.' END
  );
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', 'Reversal could not be completed. No wallet entries were saved.', 'code', SQLSTATE);
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_transfer_reversal(p_request_id uuid, p_notes text DEFAULT NULL)
RETURNS json LANGUAGE sql SECURITY INVOKER SET search_path = public, pg_temp
AS $$ SELECT wallet_reversal_private.execute(p_request_id, NULL, p_notes); $$;

CREATE OR REPLACE FUNCTION public.reverse_wallet_transfer(p_ledger_entry_id uuid, p_admin_reason text)
RETURNS json LANGUAGE sql SECURITY INVOKER SET search_path = public, pg_temp
AS $$ SELECT wallet_reversal_private.execute(NULL, p_ledger_entry_id, p_admin_reason); $$;

REVOKE ALL ON FUNCTION public.approve_transfer_reversal(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reverse_wallet_transfer(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_transfer_reversal(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_wallet_transfer(uuid, text) TO authenticated, service_role;