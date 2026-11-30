GRANT USAGE ON SCHEMA wallet_reversal_private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION wallet_reversal_private.execute(uuid, uuid, text) TO authenticated, service_role;

DO $migration$
DECLARE
  v_definition text;
BEGIN
  v_definition := pg_get_functiondef('wallet_reversal_private.execute(uuid,uuid,text)'::regprocedure);
  v_definition := replace(v_definition,
$old$  INSERT INTO public.audit_logs (action, performed_by, details)
  VALUES (
    'wallet_transfer_reversal', v_admin_email,
    jsonb_build_object('tx_id', v_tx_id, 'request_id', p_request_id, 'original_ledger_entry_id', v_entry.id,
      'amount', v_amount, 'refunded_amount', v_refund, 'pending_remainder', v_remainder,
      'is_partial', v_partial, 'reason', COALESCE(p_reason, v_request.reason))
  );$old$,
$new$  INSERT INTO public.audit_logs (action, table_name, record_id, record_data, reason, performed_by, department)
  VALUES (
    'wallet_transfer_reversal', 'ledger_entries', v_entry.id::text,
    jsonb_build_object('tx_id', v_tx_id, 'request_id', p_request_id, 'original_ledger_entry_id', v_entry.id,
      'amount', v_amount, 'refunded_amount', v_refund, 'pending_remainder', v_remainder,
      'is_partial', v_partial),
    COALESCE(p_reason, v_request.reason), v_admin_email, 'Administration'
  );$new$);
  IF position('record_data' in v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected reversal audit block was not found';
  END IF;
  EXECUTE v_definition;
END;
$migration$;