DO $$ DECLARE result jsonb; request_id bigint; BEGIN
 result:=public.apply_loyalty_arrears('b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81');
 IF result->>'ok'<>'true' OR (result->>'amount')::numeric<>86975 OR (result->>'recipients')::integer<>15 THEN RAISE EXCEPTION 'Authorized reconciliation did not match expected results'; END IF;
 request_id:=public.wake_loyalty_arrears_notices('b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81');
END $$;