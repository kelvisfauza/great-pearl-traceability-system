CREATE TABLE public.lunch_allowance_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  allowance_date date NOT NULL,
  amount_per_person numeric NOT NULL DEFAULT 3000,
  fee_per_person numeric NOT NULL DEFAULT 1600,
  status text NOT NULL DEFAULT 'pending_admin',
  notes text,
  created_by_email text NOT NULL,
  created_by_name text,
  admin_approved_by text,
  admin_approved_at timestamptz,
  finance_released_by text,
  finance_released_at timestamptz,
  rejected_by text,
  rejected_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.lunch_allowance_batches TO authenticated;
GRANT ALL ON public.lunch_allowance_batches TO service_role;
ALTER TABLE public.lunch_allowance_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin and Finance view lunch lists" ON public.lunch_allowance_batches
  FOR SELECT TO authenticated USING (public.can_approve_finance());

CREATE TABLE public.lunch_allowance_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.lunch_allowance_batches(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  employee_name text NOT NULL,
  employee_email text,
  phone text NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  provider_ref text,
  error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, employee_id)
);
GRANT SELECT ON public.lunch_allowance_items TO authenticated;
GRANT ALL ON public.lunch_allowance_items TO service_role;
ALTER TABLE public.lunch_allowance_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin and Finance view lunch recipients" ON public.lunch_allowance_items
  FOR SELECT TO authenticated USING (public.can_approve_finance());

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
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, new_values)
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
  INSERT INTO public.audit_logs(action, table_name, record_id, performed_by, new_values)
  VALUES ('lunch_allowance_'||p_decision, 'lunch_allowance_batches', b.id::text, me.email, jsonb_build_object('reason', p_reason));
  RETURN jsonb_build_object('ok', true);
END $$;

-- Service-only: atomically claim an approved list for release by a Finance user
CREATE OR REPLACE FUNCTION public.claim_lunch_allowance_release(p_batch_id uuid, p_finance_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b lunch_allowance_batches;
BEGIN
  SELECT * INTO b FROM public.lunch_allowance_batches WHERE id = p_batch_id FOR UPDATE;
  IF b.id IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'List not found'); END IF;
  IF b.status <> 'pending_finance' THEN RETURN jsonb_build_object('ok', false, 'error', 'This list is not waiting for Finance release'); END IF;
  IF lower(b.created_by_email) = lower(p_finance_email) OR lower(COALESCE(b.admin_approved_by,'')) = lower(p_finance_email) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Finance release must be done by someone who did not create or approve this list');
  END IF;
  UPDATE public.lunch_allowance_batches SET status='releasing', finance_released_by=p_finance_email, finance_released_at=now(), updated_at=now() WHERE id=b.id;
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE ALL ON FUNCTION public.create_lunch_allowance_batch(date, numeric, text, jsonb) FROM public, anon;
REVOKE ALL ON FUNCTION public.decide_lunch_allowance_batch(uuid, text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.claim_lunch_allowance_release(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_lunch_allowance_batch(date, numeric, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_lunch_allowance_batch(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_lunch_allowance_release(uuid, text) TO service_role;