DO $migration$
DECLARE v_definition text;
BEGIN
  v_definition := pg_get_functiondef('wallet_reversal_private.execute(uuid,uuid,text)'::regprocedure);
  v_definition := replace(v_definition, '''REVERSAL'', jsonb_build_object(', '''INTERNAL_TRANSFER'', jsonb_build_object(');
  IF position('''INTERNAL_TRANSFER'', jsonb_build_object(' in v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected reversal source category was not found';
  END IF;
  EXECUTE v_definition;
END;
$migration$;