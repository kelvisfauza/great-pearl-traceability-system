-- Executed through the migration tool. All fixtures and claims roll back; no provider calls.
DO $test$
DECLARE a public.employees%rowtype; worker public.employees%rowtype;
 result jsonb; b public.lunch_allowance_batches%rowtype; failure text;
BEGIN
 BEGIN
  SELECT * INTO a FROM public.employees
  WHERE auth_user_id IS NOT NULL AND role IN ('Admin','Administrator','Super Admin','Managing Director')
    AND status='Active' AND disabled IS NOT TRUE LIMIT 1;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Active Admin fixture unavailable'; END IF;
  SELECT * INTO worker FROM public.employees
  WHERE auth_user_id IS NOT NULL AND status='Active' AND disabled IS NOT TRUE
    AND role NOT IN ('Admin','Administrator','Super Admin','Managing Director')
    AND length(regexp_replace(coalesce(phone,''),'[^0-9]','','g')) >= 9 LIMIT 1;
  IF worker.id IS NULL THEN RAISE EXCEPTION 'Non-admin employee fixture unavailable'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a.auth_user_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.auth_user_id,'email',a.email,'role','authenticated')::text,true);
  result := public.create_lunch_allowance_batch('2026-12-07',3000,'Rollback only',jsonb_build_array(jsonb_build_object('employee_id',worker.id)));
  SELECT * INTO b FROM public.lunch_allowance_batches WHERE id=(result->>'id')::uuid;
  IF b.status IS DISTINCT FROM 'pending_finance' THEN RAISE EXCEPTION 'Admin submission did not go directly to Finance'; END IF;
  IF b.admin_approved_by IS DISTINCT FROM a.email OR b.admin_approved_at IS NULL THEN RAISE EXCEPTION 'Submission approval identity/time missing'; END IF;
  IF (SELECT count(*) FROM public.audit_logs WHERE record_id=b.id::text AND action='lunch_allowance_approve') <> 1 THEN RAISE EXCEPTION 'Single approval audit missing'; END IF;
  IF b.amount_per_person <> 3000 OR b.finance_released_at IS NOT NULL THEN RAISE EXCEPTION 'Approval changed amount or released funds'; END IF;
  result := public.claim_lunch_allowance_release(b.id,a.email);
  IF result->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Submitter could release their own list'; END IF;
  result := public.claim_lunch_allowance_release(b.id,worker.email);
  IF result->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Separate caller claim failed'; END IF;
  -- The edge function validates Finance role before this service-only claim.
  result := public.claim_lunch_allowance_release(b.id,worker.email);
  IF result->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Repeated release claim succeeded'; END IF;
  IF has_function_privilege('authenticated','public.claim_lunch_allowance_release(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Client can bypass Finance authorization'; END IF;
  PERFORM set_config('request.jwt.claim.sub',worker.auth_user_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',worker.auth_user_id,'email',worker.email,'role','authenticated')::text,true);
  BEGIN
   PERFORM public.create_lunch_allowance_batch('2026-12-07',3000,'Must fail',jsonb_build_array(jsonb_build_object('employee_id',worker.id)));
  EXCEPTION WHEN OTHERS THEN failure:=SQLERRM; END;
  IF failure IS DISTINCT FROM 'Only an Admin can create a lunch allowance list' THEN RAISE EXCEPTION 'Non-admin submission guard failed: %',failure; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback successful lunch tests';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END $test$;