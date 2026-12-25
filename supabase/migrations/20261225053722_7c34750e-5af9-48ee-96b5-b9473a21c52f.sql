DO $$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.waive_loan_penalty(uuid,numeric,text)'::regprocedure) INTO d;
  n := replace(d, 'public.is_current_user_admin()', 'public.treasury_is_super_admin()');
  IF n = d THEN RAISE EXCEPTION 'waive_loan_penalty: administrator check not found'; END IF;
  d := n;
  n := replace(d, 'Only administrators can waive a penalty.', 'Only the Super Admin can waive a penalty.');
  IF n = d THEN RAISE EXCEPTION 'waive_loan_penalty: message not found'; END IF;
  EXECUTE n;
END $$;