-- Rollback-only checks for administrator wallet-transfer reversals.
BEGIN;
SELECT set_config('request.jwt.claim.sub', '00b188fc-73fe-4ee7-9fe9-956ab2faa6ec', true);
SET LOCAL ROLE authenticated;

DO $test$
DECLARE
  v_pending_id constant uuid := 'b19baedd-2969-4f5c-8092-eca3e6cc92fd';
  v_sender constant text := 'eba97d3e-f098-467a-ad78-d0b9639d76a8';
  v_receiver constant text := '5ac019de-199c-4a3f-97de-96de786f55dc';
  v_sender_start numeric;
  v_sender_end numeric;
  v_entry_id uuid := gen_random_uuid();
  v_partial_entry_id uuid := gen_random_uuid();
  v_blocked_entry_id uuid := gen_random_uuid();
  v_tx constant text := 'TEST-REVERSAL-' || gen_random_uuid()::text;
  v_partial_tx constant text := v_tx || '-PARTIAL';
  v_blocked_tx constant text := v_tx || '-BLOCKED';
  v_partial_expected numeric;
  v_result json;
  v_count integer;
  v_status text;
BEGIN
  -- Exercise the real pending request in a rollback-only transaction. The
  -- canonical wallet calculation includes salary, fees, loans and reversals.
  SELECT count(*) INTO v_count FROM public.transfer_reversal_requests WHERE id = v_pending_id AND status = 'pending';
  IF v_count = 1 THEN
    v_partial_expected := public.get_effective_wallet_balance(v_receiver);
    v_result := public.approve_transfer_reversal(v_pending_id, 'Rollback-only automated check');
    IF v_partial_expected <= 0 THEN
      IF COALESCE((v_result->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'A non-positive receiver balance must not move money';
      END IF;
      IF position('no positive wallet balance' in lower(COALESCE(v_result->>'error', ''))) = 0 THEN
        RAISE EXCEPTION 'Unexpected negative-balance response: %', v_result;
      END IF;
      SELECT status INTO v_status FROM public.transfer_reversal_requests WHERE id = v_pending_id;
      IF v_status <> 'pending' THEN RAISE EXCEPTION 'A failed reversal must leave the request pending'; END IF;
    ELSE
      IF NOT COALESCE((v_result->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Positive-balance request failed: %', v_result;
      END IF;
      IF (v_result->>'refunded_amount')::numeric <> least(10000, v_partial_expected)
        OR (v_result->>'pending_remainder')::numeric <> 10000 - least(10000, v_partial_expected) THEN
        RAISE EXCEPTION 'Request reversal returned incorrect figures: %', v_result;
      END IF;
      SELECT status INTO v_status FROM public.transfer_reversal_requests WHERE id = v_pending_id;
      IF v_status <> (CASE WHEN v_partial_expected < 10000 THEN 'partial' ELSE 'approved' END) THEN
        RAISE EXCEPTION 'Request reversal saved the wrong status: %', v_status;
      END IF;
    END IF;
  END IF;

  v_sender_start := public.get_effective_wallet_balance(v_sender);

  -- Full reversal: fund the test receiver, transfer 10,000, then reverse it.
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'DEPOSIT', 500000, v_tx || '-TEST-FUNDING', 'INTERNAL_TRANSFER', jsonb_build_object('type', 'reversal_test_funding'));
  INSERT INTO public.ledger_entries (id, user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_entry_id, v_sender, 'WITHDRAWAL', -10000, v_tx || '-OUT', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'DEPOSIT', 10000, v_tx || '-IN', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));

  v_result := public.reverse_wallet_transfer(v_entry_id, 'Rollback-only automated check');
  IF NOT COALESCE((v_result->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Full reversal failed: %', v_result;
  END IF;
  IF (v_result->>'refunded_amount')::numeric <> 10000 OR COALESCE((v_result->>'is_partial')::boolean, true) THEN
    RAISE EXCEPTION 'Full reversal returned incorrect figures: %', v_result;
  END IF;

  v_sender_end := public.get_effective_wallet_balance(v_sender);
  IF v_sender_end <> v_sender_start THEN RAISE EXCEPTION 'Sender refund did not balance the original transfer'; END IF;
  SELECT count(*) INTO v_count FROM public.audit_logs
  WHERE action = 'wallet_transfer_reversal' AND record_data->>'tx_id' = v_tx;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Reversal audit record was not saved exactly once'; END IF;

  v_result := public.reverse_wallet_transfer(v_entry_id, 'Duplicate must be blocked');
  IF COALESCE((v_result->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Duplicate reversal was not blocked';
  END IF;

  -- Partial reversal: spend part of a second transfer after receipt.
  INSERT INTO public.ledger_entries (id, user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_partial_entry_id, v_sender, 'WITHDRAWAL', -600000, v_partial_tx || '-OUT', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_partial_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'DEPOSIT', 600000, v_partial_tx || '-IN', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_partial_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'WITHDRAWAL', -600000, v_partial_tx || '-SPENT', 'INTERNAL_TRANSFER', jsonb_build_object('type', 'reversal_test_spending'));
  v_partial_expected := public.get_effective_wallet_balance(v_receiver);
  v_result := public.reverse_wallet_transfer(v_partial_entry_id, 'Rollback-only partial-reversal check');
  IF NOT COALESCE((v_result->>'success')::boolean, false) THEN RAISE EXCEPTION 'Partial reversal failed: %', v_result; END IF;
  IF (v_result->>'refunded_amount')::numeric <> v_partial_expected
    OR (v_result->>'pending_remainder')::numeric <> 600000 - v_partial_expected
    OR NOT COALESCE((v_result->>'is_partial')::boolean, false) THEN
    RAISE EXCEPTION 'Partial reversal returned incorrect figures: %', v_result;
  END IF;

  -- A receiver whose canonical balance is spent below zero cannot be reversed.
  INSERT INTO public.ledger_entries (id, user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_blocked_entry_id, v_sender, 'WITHDRAWAL', -10000, v_blocked_tx || '-OUT', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_blocked_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'DEPOSIT', 10000, v_blocked_tx || '-IN', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_blocked_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  v_partial_expected := public.get_effective_wallet_balance(v_receiver);
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'WITHDRAWAL', -(v_partial_expected + 5000), v_blocked_tx || '-SPENT', 'INTERNAL_TRANSFER', jsonb_build_object('type', 'reversal_test_spending'));
  v_result := public.reverse_wallet_transfer(v_blocked_entry_id, 'Rollback-only blocked-reversal check');
  IF COALESCE((v_result->>'success')::boolean, false)
    OR position('no positive wallet balance' in lower(COALESCE(v_result->>'error', ''))) = 0 THEN
    RAISE EXCEPTION 'Negative-balance reversal was not safely blocked: %', v_result;
  END IF;
END;
$test$;
ROLLBACK;
