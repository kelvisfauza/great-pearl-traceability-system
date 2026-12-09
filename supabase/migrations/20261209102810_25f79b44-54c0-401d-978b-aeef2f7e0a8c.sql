ALTER TABLE public.buyer_contracts
  ADD COLUMN IF NOT EXISTS signed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS signed_at date,
  ADD COLUMN IF NOT EXISTS weight_basis text;

CREATE OR REPLACE FUNCTION public.trade_can_allocate() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_current_user_admin() OR public.user_has_permission('Procurement') OR public.user_has_permission('Procurement Management')
$$;
CREATE OR REPLACE FUNCTION public.trade_can_view() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.trade_can_allocate() OR public.user_has_permission('Sales') OR public.user_has_permission('Sales Marketing') OR public.user_has_permission('Finance')
$$;
REVOKE EXECUTE ON FUNCTION public.trade_can_allocate(), public.trade_can_view() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.trade_can_allocate(), public.trade_can_view() TO authenticated, service_role;

CREATE TABLE public.trade_allocation_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key text NOT NULL UNIQUE,
  contract_id uuid REFERENCES public.buyer_contracts(id),
  clearance_id uuid REFERENCES public.store_clearance_forms(id),
  sale_id uuid REFERENCES public.sales_transactions(id),
  kg numeric NOT NULL,
  business_date date NOT NULL,
  spot_reason text,
  status text NOT NULL DEFAULT 'active',
  reversal_reason text,
  reversed_by text,
  reversed_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.trade_allocation_entries(contract_id);
CREATE INDEX ON public.trade_allocation_entries(clearance_id);
CREATE INDEX ON public.trade_allocation_entries(sale_id);
GRANT SELECT ON public.trade_allocation_entries TO authenticated;
GRANT ALL ON public.trade_allocation_entries TO service_role;
ALTER TABLE public.trade_allocation_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trade staff view allocations" ON public.trade_allocation_entries FOR SELECT TO authenticated USING (public.trade_can_view());

CREATE TABLE public.contract_extensions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.buyer_contracts(id),
  extra_kg numeric NOT NULL DEFAULT 0,
  new_end_date date,
  signed_document_path text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_by text NOT NULL,
  requested_by_uid uuid NOT NULL,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.contract_extensions(contract_id);
GRANT SELECT ON public.contract_extensions TO authenticated;
GRANT ALL ON public.contract_extensions TO service_role;
ALTER TABLE public.contract_extensions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trade staff view extensions" ON public.contract_extensions FOR SELECT TO authenticated USING (public.trade_can_view());

CREATE TABLE public.trade_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  contract_id uuid REFERENCES public.buyer_contracts(id),
  clearance_id uuid REFERENCES public.store_clearance_forms(id),
  sale_id uuid REFERENCES public.sales_transactions(id),
  details text,
  owner text,
  due_date date,
  status text NOT NULL DEFAULT 'open',
  resolution text,
  resolved_by text,
  resolved_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.trade_exceptions(contract_id);
CREATE INDEX ON public.trade_exceptions(clearance_id);
CREATE INDEX ON public.trade_exceptions(sale_id);
CREATE INDEX ON public.trade_exceptions(status);
GRANT SELECT ON public.trade_exceptions TO authenticated;
GRANT ALL ON public.trade_exceptions TO service_role;
ALTER TABLE public.trade_exceptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trade staff view exceptions" ON public.trade_exceptions FOR SELECT TO authenticated USING (public.trade_can_view());

CREATE OR REPLACE FUNCTION public._trade_actor() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce((SELECT name FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1), auth.uid()::text)
$$;
REVOKE EXECUTE ON FUNCTION public._trade_actor() FROM public, anon, authenticated;

-- Queue: releases plus sales not covered by a linked release
CREATE OR REPLACE FUNCTION public.trade_allocation_queue()
RETURNS TABLE(item_kind text, item_id uuid, ref text, business_date date, quality text, buyer text, kg numeric, allocated_kg numeric, remaining_kg numeric, bucket text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.trade_can_view() THEN RAISE EXCEPTION 'not_allowed'; END IF;
  RETURN QUERY
  WITH items AS (
    SELECT 'release'::text k, c.id, coalesce(c.delivery_note_number, c.form_number) r, c.clearance_date d, c.coffee_type q, c.destination_buyer b, c.total_weight_kg w,
      coalesce((SELECT sum(e.kg) FROM trade_allocation_entries e WHERE e.status='active' AND (e.clearance_id=c.id OR (c.sale_id IS NOT NULL AND e.sale_id=c.sale_id))),0)
      + coalesce((SELECT sum(a.allocated_kg) FROM contract_allocations a WHERE c.sale_id IS NOT NULL AND a.sale_id=c.sale_id),0) al
    FROM store_clearance_forms c
    UNION ALL
    SELECT 'sale', s.id, s.customer, s.date, s.coffee_type, s.customer, s.weight,
      coalesce((SELECT sum(e.kg) FROM trade_allocation_entries e WHERE e.status='active' AND e.sale_id=s.id),0)
      + coalesce((SELECT sum(a.allocated_kg) FROM contract_allocations a WHERE a.sale_id=s.id),0)
    FROM sales_transactions s
    WHERE NOT EXISTS (SELECT 1 FROM store_clearance_forms c WHERE c.sale_id = s.id)
  )
  SELECT k, id, r, d, q, b, w, al, greatest(w-al,0),
    CASE WHEN w-al <= 0 THEN 'allocated' WHEN d < DATE '2026-12-09' THEN 'review' ELSE 'needs_allocation' END
  FROM items ORDER BY d DESC;
END $$;

CREATE OR REPLACE FUNCTION public.trade_contract_limits(p_contract uuid, OUT contracted numeric, OUT period_end date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT c.total_quantity + coalesce((SELECT sum(x.extra_kg) FROM contract_extensions x WHERE x.contract_id=c.id AND x.status='approved'),0),
         greatest(c.delivery_period_end, (SELECT max(x.new_end_date) FROM contract_extensions x WHERE x.contract_id=c.id AND x.status='approved'))
  FROM buyer_contracts c WHERE c.id = p_contract
$$;

CREATE OR REPLACE FUNCTION public.trade_allocate(p_request_key text, p_kind text, p_item_id uuid, p_contract_id uuid, p_kg numeric, p_spot_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_existing trade_allocation_entries; v_kg numeric; v_date date; v_q text; v_sale uuid; v_clear uuid; v_al numeric;
  v_c buyer_contracts; v_lim record; v_res numeric; v_id uuid;
BEGIN
  IF NOT public.trade_can_allocate() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  IF coalesce(trim(p_request_key),'')='' THEN RETURN jsonb_build_object('ok',false,'error','request_key_required'); END IF;
  SELECT * INTO v_existing FROM trade_allocation_entries WHERE request_key=p_request_key;
  IF FOUND THEN RETURN jsonb_build_object('ok',true,'id',v_existing.id,'replayed',true); END IF;
  IF NOT (p_kg > 0) THEN RETURN jsonb_build_object('ok',false,'error','invalid_kg'); END IF;

  IF p_kind='release' THEN
    SELECT id, sale_id, total_weight_kg, clearance_date, coffee_type INTO v_clear, v_sale, v_kg, v_date, v_q FROM store_clearance_forms WHERE id=p_item_id FOR UPDATE;
  ELSIF p_kind='sale' THEN
    SELECT id INTO v_clear FROM store_clearance_forms WHERE sale_id=p_item_id LIMIT 1;
    IF v_clear IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'error','sale_covered_by_release'); END IF;
    SELECT id, weight, date, coffee_type INTO v_sale, v_kg, v_date, v_q FROM sales_transactions WHERE id=p_item_id FOR UPDATE;
  ELSE RETURN jsonb_build_object('ok',false,'error','invalid_kind'); END IF;
  IF v_kg IS NULL THEN RETURN jsonb_build_object('ok',false,'error','item_not_found'); END IF;

  v_al := coalesce((SELECT sum(kg) FROM trade_allocation_entries WHERE status='active' AND ((v_clear IS NOT NULL AND clearance_id=v_clear) OR (v_sale IS NOT NULL AND sale_id=v_sale))),0)
        + coalesce((SELECT sum(allocated_kg) FROM contract_allocations WHERE v_sale IS NOT NULL AND sale_id=v_sale),0);
  IF p_kg > v_kg - v_al THEN RETURN jsonb_build_object('ok',false,'error','over_item'); END IF;

  IF p_contract_id IS NULL THEN
    IF coalesce(trim(p_spot_reason),'')='' THEN RETURN jsonb_build_object('ok',false,'error','spot_reason_required'); END IF;
  ELSE
    SELECT * INTO v_c FROM buyer_contracts WHERE id=p_contract_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','unknown_contract'); END IF;
    IF NOT v_c.signed THEN RETURN jsonb_build_object('ok',false,'error','contract_unsigned'); END IF;
    IF lower(trim(v_c.quality)) <> lower(trim(v_q)) THEN RETURN jsonb_build_object('ok',false,'error','quality_mismatch'); END IF;
    SELECT * INTO v_lim FROM trade_contract_limits(p_contract_id);
    IF v_date < v_c.delivery_period_start OR v_date > v_lim.period_end THEN RETURN jsonb_build_object('ok',false,'error','outside_period'); END IF;
    v_res := coalesce((SELECT sum(kg) FROM trade_allocation_entries WHERE status='active' AND contract_id=p_contract_id),0)
           + coalesce((SELECT sum(allocated_kg) FROM contract_allocations WHERE contract_id=p_contract_id),0);
    IF p_kg > v_lim.contracted - v_res THEN RETURN jsonb_build_object('ok',false,'error','over_contract'); END IF;
  END IF;

  INSERT INTO trade_allocation_entries(request_key, contract_id, clearance_id, sale_id, kg, business_date, spot_reason, created_by)
  VALUES (p_request_key, p_contract_id, v_clear, v_sale, p_kg, v_date, nullif(trim(p_spot_reason),''), public._trade_actor())
  RETURNING id INTO v_id;
  INSERT INTO audit_logs(action, table_name, record_id, performed_by, new_values)
  VALUES ('TRADE_ALLOCATE','trade_allocation_entries',v_id::text,public._trade_actor(),jsonb_build_object('kind',p_kind,'item',p_item_id,'contract',p_contract_id,'kg',p_kg));
  RETURN jsonb_build_object('ok',true,'id',v_id);
END $$;

CREATE OR REPLACE FUNCTION public.trade_reverse_allocation(p_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v trade_allocation_entries;
BEGIN
  IF NOT public.trade_can_allocate() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  IF coalesce(trim(p_reason),'')='' THEN RETURN jsonb_build_object('ok',false,'error','reason_required'); END IF;
  SELECT * INTO v FROM trade_allocation_entries WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','not_found'); END IF;
  IF v.status <> 'active' THEN RETURN jsonb_build_object('ok',true,'replayed',true); END IF;
  UPDATE trade_allocation_entries SET status='reversed', reversal_reason=trim(p_reason), reversed_by=public._trade_actor(), reversed_at=now() WHERE id=p_id;
  INSERT INTO audit_logs(action, table_name, record_id, performed_by, new_values)
  VALUES ('TRADE_ALLOCATION_REVERSED','trade_allocation_entries',p_id::text,public._trade_actor(),jsonb_build_object('reason',p_reason,'kg',v.kg));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.trade_request_extension(p_contract uuid, p_extra_kg numeric, p_new_end date, p_doc text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.trade_can_allocate() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  IF coalesce(trim(p_doc),'')='' THEN RETURN jsonb_build_object('ok',false,'error','signed_document_required'); END IF;
  IF coalesce(trim(p_reason),'')='' THEN RETURN jsonb_build_object('ok',false,'error','reason_required'); END IF;
  IF coalesce(p_extra_kg,0) < 0 OR (coalesce(p_extra_kg,0)=0 AND p_new_end IS NULL) THEN RETURN jsonb_build_object('ok',false,'error','nothing_to_extend'); END IF;
  INSERT INTO contract_extensions(contract_id, extra_kg, new_end_date, signed_document_path, reason, requested_by, requested_by_uid)
  VALUES (p_contract, coalesce(p_extra_kg,0), p_new_end, trim(p_doc), trim(p_reason), public._trade_actor(), auth.uid()) RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok',true,'id',v_id);
END $$;

CREATE OR REPLACE FUNCTION public.trade_decide_extension(p_id uuid, p_approve boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v contract_extensions;
BEGIN
  IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  SELECT * INTO v FROM contract_extensions WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','not_found'); END IF;
  IF v.status <> 'pending' THEN RETURN jsonb_build_object('ok',false,'error','already_decided'); END IF;
  IF v.requested_by_uid = auth.uid() THEN RETURN jsonb_build_object('ok',false,'error','same_person'); END IF;
  UPDATE contract_extensions SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END, decided_by=public._trade_actor(), decided_at=now() WHERE id=p_id;
  INSERT INTO audit_logs(action, table_name, record_id, performed_by, new_values)
  VALUES ('CONTRACT_EXTENSION_DECIDED','contract_extensions',p_id::text,public._trade_actor(),jsonb_build_object('approved',p_approve));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.trade_raise_exception(p_kind text, p_contract uuid, p_clearance uuid, p_sale uuid, p_details text, p_owner text, p_due date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.trade_can_view() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  IF p_kind NOT IN ('expiring_contract','unallocated_sale','missing_buyer_receipt','quantity_difference','price_exception','other') THEN RETURN jsonb_build_object('ok',false,'error','invalid_kind'); END IF;
  INSERT INTO trade_exceptions(kind, contract_id, clearance_id, sale_id, details, owner, due_date, created_by)
  VALUES (p_kind, p_contract, p_clearance, p_sale, p_details, p_owner, p_due, public._trade_actor()) RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok',true,'id',v_id);
END $$;

CREATE OR REPLACE FUNCTION public.trade_resolve_exception(p_id uuid, p_resolution text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.trade_can_view() THEN RETURN jsonb_build_object('ok',false,'error','not_allowed'); END IF;
  IF coalesce(trim(p_resolution),'')='' THEN RETURN jsonb_build_object('ok',false,'error','resolution_required'); END IF;
  UPDATE trade_exceptions SET status='resolved', resolution=trim(p_resolution), resolved_by=public._trade_actor(), resolved_at=now() WHERE id=p_id AND status='open';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','not_open'); END IF;
  RETURN jsonb_build_object('ok',true);
END $$;

REVOKE EXECUTE ON FUNCTION public.trade_allocation_queue(), public.trade_contract_limits(uuid), public.trade_allocate(text,text,uuid,uuid,numeric,text), public.trade_reverse_allocation(uuid,text), public.trade_request_extension(uuid,numeric,date,text,text), public.trade_decide_extension(uuid,boolean), public.trade_raise_exception(text,uuid,uuid,uuid,text,text,date), public.trade_resolve_exception(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.trade_allocation_queue(), public.trade_contract_limits(uuid), public.trade_allocate(text,text,uuid,uuid,numeric,text), public.trade_reverse_allocation(uuid,text), public.trade_request_extension(uuid,numeric,date,text,text), public.trade_decide_extension(uuid,boolean), public.trade_raise_exception(text,uuid,uuid,uuid,text,text,date), public.trade_resolve_exception(uuid,text) TO authenticated, service_role;