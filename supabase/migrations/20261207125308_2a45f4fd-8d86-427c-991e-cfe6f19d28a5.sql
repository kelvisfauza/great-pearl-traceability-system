CREATE OR REPLACE FUNCTION public.create_lunch_allowance_batch(p_date date, p_amount numeric, p_notes text, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me employees; v_id uuid; it jsonb; e employees; v_phone text; n int := 0;
BEGIN
  IF NOT public.is_current_user_admin() THEN RAISE EXCEPTION 'Only an Admin can create a lunch allowance list'; END IF;
  SELECT * INTO me FROM public.get_current_employee();
  IF p_amount IS NULL OR p_amount < 500 OR p_amount > 100000 THEN RAISE EXCEPTION 'Amount must be between 500 and 100,000'; END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Choose at least one employee'; END IF;
  INSERT INTO public.lunch_allowance_batches(allowance_date, amount_per_person, notes, created_by_email, created_by_name)
  VALUES (p_date, p_amount, NULLIF(trim(p_notes),''), me.email, me.name) RETURNING id INTO v_id;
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
  VALUES ('lunch_allowance_created', 'lunch_allowance_batches', v_id::text, me.email, jsonb_build_object('count', n, 'amount', p_amount, 'date', p_date));
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'count', n);
END $$;
CREATE OR REPLACE FUNCTION public.decide_lunch_allowance_batch(p_batch_id uuid, p_decision text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me employees; b lunch_allowance_batches;
BEGIN
  SELECT * INTO me FROM public.get_current_employee();
  SELECT * INTO b FROM public.lunch_allowance_batches WHERE id = p_batch_id FOR UPDATE;
  IF b.id IS NULL THEN RAISE EXCEPTION 'List not found'; END IF;
  IF p_decision = 'approve' THEN
    IF NOT public.is_current_user_admin() THEN RAISE EXCEPTION 'Only an Admin can approve'; END IF;
    IF b.status <> 'pending_admin' THEN RAISE EXCEPTION 'This list is no longer waiting for Admin approval'; END IF;
    IF lower(b.created_by_email) = lower(me.email) THEN RAISE EXCEPTION 'Another Admin must approve a list you created'; END IF;
    UPDATE public.lunch_allowance_batches SET status='pending_finance', admin_approved_by=me.email, admin_approved_at=now(), updated_at=now() WHERE id=b.id;
  ELSIF p_decision = 'reject' THEN
    IF NOT public.can_approve_finance() THEN RAISE EXCEPTION 'Not allowed'; END IF;
    IF b.status NOT IN ('pending_admin','pending_finance') THEN RAISE EXCEPTION 'This list can no longer be rejected'; END IF;
    IF COALESCE(trim(p_reason),'') = '' THEN RAISE EXCEPTION 'Give a reason'; END IF;
    UPDATE public.lunch_allowance_batches SET status='rejected', rejected_by=me.email, rejected_at=now(), rejection_reason=trim(p_reason), updated_at=now() WHERE id=b.id;
  ELSE RAISE EXCEPTION 'Unknown decision'; END IF;
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, record_data)
  VALUES ('lunch_allowance_'||p_decision, 'lunch_allowance_batches', b.id::text, me.email, jsonb_build_object('reason', p_reason));
  RETURN jsonb_build_object('ok', true);
END $$;