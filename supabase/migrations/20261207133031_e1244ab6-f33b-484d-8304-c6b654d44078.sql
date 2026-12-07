CREATE OR REPLACE FUNCTION public.create_lunch_allowance_batch(p_date date, p_amount numeric, p_notes text, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me employees; v_id uuid; it jsonb; e employees; v_phone text; n int := 0;
BEGIN
  IF NOT public.is_current_user_admin() THEN RAISE EXCEPTION 'Only an Admin can create a lunch allowance list'; END IF;
  SELECT * INTO me FROM public.get_current_employee();
  IF me.id IS NULL OR me.email IS NULL THEN RAISE EXCEPTION 'An authenticated employee is required'; END IF;
  IF p_amount IS NULL OR p_amount < 500 OR p_amount > 100000 THEN RAISE EXCEPTION 'Amount must be between 500 and 100,000'; END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Choose at least one employee'; END IF;
  INSERT INTO public.lunch_allowance_batches(allowance_date, amount_per_person, notes, created_by_email, created_by_name, status, admin_approved_by, admin_approved_at)
  VALUES (p_date, p_amount, NULLIF(trim(p_notes),''), me.email, me.name, 'pending_finance', me.email, now()) RETURNING id INTO v_id;
  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO e FROM public.employees WHERE id = (it->>'employee_id')::uuid;
    IF e.id IS NULL OR COALESCE(e.disabled,false) OR e.status <> 'Active' THEN
      RAISE EXCEPTION 'Employee % is not an active employee', it->>'employee_id';
    END IF;
    v_phone := regexp_replace(COALESCE(NULLIF(it->>'phone',''), e.phone, ''), '[^0-9]', '', 'g');
    IF length(v_phone) < 9 THEN RAISE EXCEPTION '% has no valid phone number', e.name; END IF;
    INSERT INTO public.lunch_allowance_items(batch_id, employee_id, employee_name, employee_email, phone, amount)
    VALUES (v_id, e.id, e.name, e.email, v_phone, p_amount);
    n := n + 1;
  END LOOP;
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, record_data)
  VALUES ('lunch_allowance_created', 'lunch_allowance_batches', v_id::text, me.email, jsonb_build_object('count', n, 'amount', p_amount, 'date', p_date, 'status', 'pending_finance', 'admin_approval', 'submission'));
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, record_data)
  VALUES ('lunch_allowance_approve', 'lunch_allowance_batches', v_id::text, me.email, jsonb_build_object('basis', 'admin_submission', 'status', 'pending_finance'));
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'count', n);
END $$;

WITH moved AS (
  UPDATE public.lunch_allowance_batches
  SET status='pending_finance', admin_approved_by=created_by_email, admin_approved_at=now(), updated_at=now()
  WHERE id='1f6c97d9-3fcb-49f0-a5c0-fe4acd0311d1'::uuid
    AND status='pending_admin' AND lower(created_by_email)='fauzakusa@greatpearlcoffee.com'
    AND admin_approved_by IS NULL AND finance_released_at IS NULL
  RETURNING id, created_by_email
)
INSERT INTO public.audit_logs(action,table_name,record_id,performed_by,record_data)
SELECT 'lunch_allowance_approve','lunch_allowance_batches',id::text,created_by_email,
jsonb_build_object('basis','owner_confirmed_submission_counts','previous_status','pending_admin','status','pending_finance') FROM moved;