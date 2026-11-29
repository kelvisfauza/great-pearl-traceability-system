-- Rollback-only salary waiver and recorder tests; no test records survive.
DO $$
DECLARE v_actor uuid; v_denied boolean; v_first jsonb;
 v_sub text := current_setting('request.jwt.claim.sub',true);
 v_claims text := current_setting('request.jwt.claims',true);
BEGIN
 ASSERT NOT has_table_privilege('anon','public.patricia_salary_waivers','SELECT'), 'Visitors cannot read waivers';
 ASSERT has_table_privilege('authenticated','public.patricia_salary_waivers','SELECT'), 'Authorised staff can reach waiver reads';
 ASSERT NOT has_table_privilege('authenticated','public.patricia_salary_waivers','INSERT'), 'Staff cannot create unauthorised waivers';
 ASSERT NOT has_table_privilege('authenticated','public.patricia_salary_waivers','UPDATE'), 'Staff cannot change waivers';
 ASSERT (SELECT amount=50000 FROM public.patricia_salary_waivers WHERE salary_month='2026-11-01'), 'November waiver is exactly UGX 50,000';
 ASSERT (SELECT count(*)=1 FROM public.audit_logs WHERE action='patricia_salary_waiver_recorded' AND record_id=(SELECT id::text FROM public.patricia_salary_waivers WHERE salary_month='2026-11-01')), 'November waiver has one audit record';
 ASSERT NOT EXISTS(SELECT 1 FROM public.patricia_salary_waivers WHERE salary_month='2026-12-01'), 'November waiver does not carry into December';
 SELECT auth_user_id INTO v_actor FROM public.employees WHERE lower(email)='fauzakusa@greatpearlcoffee.com' AND auth_user_id IS NOT NULL LIMIT 1;
 ASSERT v_actor IS NOT NULL, 'Authorised test actor exists';
 PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
 ASSERT public.can_track_patricia_salary(), 'Existing administrator can read salary tracking';
 ASSERT (SELECT sum((s->>'paid_salary_amount')::numeric)=100000 FROM jsonb_array_elements(public.patricia_cooking_requests('2026-11-01')) s), 'November has UGX 100,000 confirmed salary before the pending payment';
 ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(public.patricia_cooking_requests('2026-11-01')) s WHERE s->>'id'='8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e' AND (s->>'paid_salary_amount')::numeric=0), 'Pending November salary is not counted as paid';
 ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.patricia_cooking_requests('2026-12-01')) s WHERE s->>'id'='8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e'), 'November request does not enter December salary';
 BEGIN
  INSERT INTO public.patricia_salary_waivers(salary_month,amount,reason,approved_by) VALUES ('1900-03-01',50000,'Rollback test waiver','test only');
  FOR i IN 1..3 LOOP
   v_first := public.record_patricia_salary_instalment(('1900-03-0'||i)::date,'waiver-test-'||i,'rollback only',gen_random_uuid());
  END LOOP;
  ASSERT (SELECT sum(amount)=150000 FROM public.patricia_salary_instalments WHERE salary_month='1900-03-01'), 'Waiver leaves UGX 150,000 recordable salary';
  v_denied:=false;
  BEGIN
   PERFORM public.record_patricia_salary_instalment('1900-03-04','waiver-test-4','rollback only',gen_random_uuid());
  EXCEPTION WHEN raise_exception THEN v_denied:=SQLERRM='Monthly salary remaining after the approved waiver has been reached'; END;
  ASSERT v_denied, 'Approved waiver reduces the database recording cap';
  v_denied:=false;
  BEGIN
   UPDATE public.patricia_salary_waivers SET amount=100000 WHERE salary_month='1900-03-01';
  EXCEPTION WHEN raise_exception THEN v_denied:=SQLERRM='Salary waivers are immutable'; END;
  ASSERT v_denied, 'Waiver audit trail cannot be overwritten';
  RAISE EXCEPTION USING ERRCODE='P0099',MESSAGE='Rollback successful waiver tests';
 EXCEPTION WHEN SQLSTATE 'P0099' THEN NULL; END;
 ASSERT NOT EXISTS(SELECT 1 FROM public.patricia_salary_waivers WHERE salary_month='1900-03-01'), 'No test waiver survives';
 ASSERT NOT EXISTS(SELECT 1 FROM public.patricia_salary_instalments WHERE salary_month='1900-03-01'), 'No test salary records survive';
 PERFORM set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
 PERFORM set_config('request.jwt.claims',coalesce(v_claims,''),true);
END; $$;