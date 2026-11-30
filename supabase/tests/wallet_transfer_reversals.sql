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
  v_receiver_start numeric;
  v_entry_id uuid := gen_random_uuid();
  v_partial_entry_id uuid := gen_random_uuid();
  v_tx constant text := 'TEST-REVERSAL-' || gen_random_uuid()::text;
  v_partial_tx constant text := v_tx || '-PARTIAL';
  v_partial_expected numeric;
  v_result json;
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.transfer_reversal_requests WHERE id = v_pending_id AND status = 'pending';
  IF v_count = 1 THEN
    v_result := public.approve_transfer_reversal(v_pending_id, 'Rollback-only automated check');
    IF COALESCE((v_result->>'success')::boolean, false) THEN
      RAISE EXCEPTION 'The negative-balance request should not have moved money';
    END IF;
    IF position('no positive wallet balance' in lower(COALESCE(v_result->>'error', ''))) = 0 THEN
      RAISE EXCEPTION 'Unexpected negative-balance response: %', v_result;
    END IF;
    SELECT count(*) INTO v_count FROM public.transfer_reversal_requests WHERE id = v_pending_id AND status = 'pending';
    IF v_count <> 1 THEN RAISE EXCEPTION 'A failed reversal must leave the request pending'; END IF;
  END IF;

  SELECT COALESCE(sum(amount), 0) INTO v_sender_start FROM public.ledger_entries
  WHERE user_id = v_sender AND entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT');
  SELECT COALESCE(sum(amount), 0) INTO v_receiver_start FROM public.ledger_entries
  WHERE user_id = v_receiver AND entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT');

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

  SELECT COALESCE(sum(amount), 0) INTO v_count FROM public.ledger_entries
  WHERE user_id = v_sender AND entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT');
  IF v_count <> v_sender_start THEN RAISE EXCEPTION 'Sender refund did not balance the original transfer'; END IF;
  SELECT count(*) INTO v_count FROM public.audit_logs
  WHERE action = 'wallet_transfer_reversal' AND record_data->>'tx_id' = v_tx;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Reversal audit record was not saved exactly once'; END IF;

  v_result := public.reverse_wallet_transfer(v_entry_id, 'Duplicate must be blocked');
  IF COALESCE((v_result->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'Duplicate reversal was not blocked';
  END IF;

  -- Spend part of the second transfer after receipt so only a partial refund remains available.
  INSERT INTO public.ledger_entries (id, user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_partial_entry_id, v_sender, 'WITHDRAWAL', -600000, v_partial_tx || '-OUT', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_partial_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'DEPOSIT', 600000, v_partial_tx || '-IN', 'INTERNAL_TRANSFER', jsonb_build_object(
    'type', 'wallet_transfer', 'tx_id', v_partial_tx, 'from_name', 'Test Sender', 'from_email', 'bwambalebenson@greatpearlcoffee.com',
    'to_name', 'Test Receiver', 'to_email', 'sserunkumataufiq@greatpearlcoffee.com'));
  INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
  VALUES (v_receiver, 'WITHDRAWAL', -500000, v_partial_tx || '-SPENT', 'INTERNAL_TRANSFER', jsonb_build_object('type', 'reversal_test_spending'));
  SELECT COALESCE(sum(amount), 0) INTO v_partial_expected FROM public.ledger_entries
  WHERE user_id = v_receiver AND entry_type IN ('LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT');
  v_result := public.reverse_wallet_transfer(v_partial_entry_id, 'Rollback-only partial-reversal check');
  IF NOT COALESCE((v_result->>'success')::boolean, false) THEN RAISE EXCEPTION 'Partial reversal failed: %', v_result; END IF;
  IF (v_result->>'refunded_amount')::numeric <> v_partial_expected
    OR (v_result->>'pending_remainder')::numeric <> 600000 - v_partial_expected
    OR NOT COALESCE((v_result->>'is_partial')::boolean, false) THEN
    RAISE EXCEPTION 'Partial reversal returned incorrect figures: %', v_result;
  END IF;
END;
$test$;
ROLLBACK;
