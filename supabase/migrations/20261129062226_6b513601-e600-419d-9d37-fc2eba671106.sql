DO $$ DECLARE v_actor uuid; v_rows jsonb; BEGIN
 FOR v_actor IN SELECT auth_user_id FROM public.employees WHERE status='Active' AND NOT coalesce(disabled,false) AND auth_user_id IS NOT NULL LOOP
  PERFORM set_config('request.jwt.claim.sub',v_actor::text,true); EXIT WHEN salary_tracker_private.can_track_patricia_salary();
 END LOOP;
 ASSERT salary_tracker_private.can_track_patricia_salary(), 'Authorised staff account required';
 v_rows:=public.patricia_cooking_requests('2026-11-01');
 ASSERT (SELECT sum((s->>'paid_salary_amount')::numeric)=100000 FROM jsonb_array_elements(v_rows) s), 'November salary paid must be 100,000';
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_rows) s WHERE s->>'id'='8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e' AND (s->>'paid_salary_amount')::numeric=0), 'Pending meal salary is unpaid';
 v_rows:=public.patricia_cooking_requests('2026-10-01');
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_rows) s WHERE s->>'id'='617b9c6f-9bad-4d1c-924f-f3c612ad1ac8' AND (s->>'recorded_paid_amount')::numeric=0), 'Failed older cooking payment is unpaid';
 ASSERT EXISTS (SELECT 1 FROM jsonb_array_elements(v_rows) s WHERE s->>'id'='36d41b3c-9d3a-4045-9516-533c57acc346' AND (s->>'recorded_paid_amount')::numeric=80000 AND (s->>'needs_review')::boolean), 'Older successful cooking payment is visible for review';
END $$;