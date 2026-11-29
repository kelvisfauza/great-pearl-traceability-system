DO $$
DECLARE v_actor uuid; v_sources jsonb; v_denied boolean; v_sub text := current_setting('request.jwt.claim.sub',true);
BEGIN
 ASSERT NOT has_function_privilege('anon','public.patricia_cooking_requests(date)','EXECUTE'), 'Visitors cannot fetch cooking salary';
 PERFORM set_config('request.jwt.claim.sub','',true);
 v_denied := false;
 BEGIN PERFORM public.patricia_cooking_requests('2026-11-01');
 EXCEPTION WHEN insufficient_privilege THEN v_denied := true; END;
 ASSERT v_denied, 'Signed-out callers cannot fetch cooking salary';
 FOR v_actor IN SELECT auth_user_id FROM public.employees WHERE status='Active' AND NOT coalesce(disabled,false) AND auth_user_id IS NOT NULL LOOP
  PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
  EXIT WHEN salary_tracker_private.can_track_patricia_salary();
 END LOOP;
 ASSERT salary_tracker_private.can_track_patricia_salary(), 'An authorised salary staff account is required';
 v_sources := public.patricia_cooking_requests('2026-11-01');
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) s WHERE s->>'id'='94a00501-8119-4338-b16d-6f5fee86e708' AND (s->>'paid_salary_amount')::numeric=100000 AND (s->>'charge_amount')::numeric=3000), 'Paid cooking request must contribute 100,000 salary and exclude 3,000 charges';
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) s WHERE s->>'id'='8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e' AND (s->>'paid_salary_amount')::numeric=0 AND (s->>'salary_amount')::numeric=50000 AND (s->>'charge_amount')::numeric=2000), 'Pending cooking request must contribute zero paid salary';
 ASSERT (SELECT sum((s->>'paid_salary_amount')::numeric)=100000 FROM jsonb_array_elements(v_sources) s), 'November linked salary paid must be exactly 100,000';
 v_denied := false;
 BEGIN
  PERFORM public.record_patricia_salary_instalment('2026-11-26','GSP-94a005-1-1795681189094','duplicate test',gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN v_denied := SQLERRM='This payment is already linked from the vendor account'; END;
 ASSERT v_denied, 'Linked vendor payment cannot be manually recorded twice';
 v_sources := public.patricia_cooking_requests('2026-10-01');
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) s WHERE s->>'id'='617b9c6f-9bad-4d1c-924f-f3c612ad1ac8' AND (s->>'recorded_paid_amount')::numeric=0), 'Failed older cooking payment counts as unpaid';
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) s WHERE s->>'id'='36d41b3c-9d3a-4045-9516-533c57acc346' AND (s->>'recorded_paid_amount')::numeric=80000 AND (s->>'needs_review')::boolean), 'Successful older cooking payment is visible for review';
 PERFORM set_config('request.jwt.claim.sub',coalesce(v_sub,''),true);
END;
$$;