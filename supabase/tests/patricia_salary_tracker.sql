-- Tests use rollback-only subtransactions; no salary/payment records survive.
DO $$
DECLARE
 v_actor uuid; v_candidate uuid; v_id uuid; v_first jsonb; v_repeat jsonb;
 v_denied boolean; v_count integer; v_sub text := current_setting('request.jwt.claim.sub',true);
 v_claims text := current_setting('request.jwt.claims',true);
BEGIN
 ASSERT NOT has_table_privilege('anon','public.patricia_salary_instalments','SELECT'), 'Visitors must not read salary records';
 ASSERT NOT has_table_privilege('authenticated','public.patricia_salary_instalments','INSERT'), 'Staff must use the guarded recorder';
 ASSERT NOT has_function_privilege('anon','public.record_patricia_salary_instalment(date,text,text,uuid)','EXECUTE'), 'Visitors must not record salary';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claims','{}',true);
 ASSERT NOT public.can_track_patricia_salary(), 'Signed-out callers must be denied';
 v_denied := false;
 BEGIN
  PERFORM public.record_patricia_salary_instalment('1900-01-01','test-ref','',gen_random_uuid());
 EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
 END;
 ASSERT v_denied, 'The recording boundary must enforce sign-in';

 FOR v_candidate IN SELECT auth_user_id FROM public.employees WHERE status='Active' AND NOT coalesce(disabled,false) AND auth_user_id IS NOT NULL LOOP
  PERFORM set_config('request.jwt.claim.sub',v_candidate::text,true);
  IF public.can_track_patricia_salary() THEN v_actor := v_candidate; EXIT; END IF;
 END LOOP;
 ASSERT v_actor IS NOT NULL, 'An existing authorised staff account is needed for rollback tests';
 PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
 ASSERT NOT EXISTS (SELECT 1 FROM public.patricia_salary_instalments WHERE salary_month='1900-01-01'), 'Test month must be empty';
 BEGIN
  v_id := gen_random_uuid();
  v_first := public.record_patricia_salary_instalment('1900-01-01','tracker-test-1','rollback test',v_id);
  v_repeat := public.record_patricia_salary_instalment('1900-01-01','tracker-test-1','rollback test',v_id);
  ASSERT v_first->>'id'=v_repeat->>'id', 'A retry must return the original saved entry';
  ASSERT (v_first->>'amount')::integer=50000, 'Each instalment must be UGX 50,000';
  ASSERT v_first->>'recorded_by'=v_actor::text, 'Recorder must come from the authenticated staff account';
  v_denied := false;
  BEGIN
   PERFORM public.record_patricia_salary_instalment('1900-01-01','tracker-test-1','',gen_random_uuid());
  EXCEPTION WHEN unique_violation THEN v_denied := true;
  END;
  ASSERT v_denied, 'A duplicate receipt must be rejected';
  FOR v_count IN 2..4 LOOP
   PERFORM public.record_patricia_salary_instalment(('1900-01-0'||v_count)::date,'tracker-test-'||v_count,'',gen_random_uuid());
  END LOOP;
  ASSERT (SELECT sum(amount)=200000 AND count(*)=4 FROM public.patricia_salary_instalments WHERE salary_month='1900-01-01'), 'Four entries must total exactly UGX 200,000';
  v_denied := false;
  BEGIN
   PERFORM public.record_patricia_salary_instalment('1900-01-05','tracker-test-5','',gen_random_uuid());
  EXCEPTION WHEN raise_exception THEN v_denied := SQLERRM='UGX 200,000 monthly salary cap reached';
  END;
  ASSERT v_denied, 'A fifth instalment must fail at the database boundary';
  v_denied := false;
  BEGIN
   INSERT INTO public.patricia_salary_instalments(salary_month,paid_on,amount,instalment_number,payment_reference,submission_id,recorded_by,recorded_by_name)
   VALUES ('1900-02-01','1900-02-01',40000,1,'invalid-amount',gen_random_uuid(),v_actor,'forged');
  EXCEPTION WHEN raise_exception THEN v_denied := SQLERRM='Each instalment must be UGX 50,000';
  END;
  ASSERT v_denied, 'A non-50,000 entry must fail even through a direct privileged insert';
  v_denied := false;
  BEGIN
   UPDATE public.patricia_salary_instalments SET amount=100000 WHERE id=(v_first->>'id')::uuid;
  EXCEPTION WHEN raise_exception THEN v_denied := SQLERRM='Salary tracker records are immutable';
  END;
  ASSERT v_denied, 'Recorded salary must retain its immutable audit trail';
  RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='Rollback successful test entries';
 EXCEPTION WHEN SQLSTATE 'P0099' THEN NULL;
 END;
 ASSERT NOT EXISTS (SELECT 1 FROM public.patricia_salary_instalments WHERE salary_month='1900-01-01'), 'Test records must not survive';
 PERFORM set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
 PERFORM set_config('request.jwt.claims',coalesce(v_claims,''),true);
END;
$$;