CREATE OR REPLACE FUNCTION salary_tracker_private.cooking_requests(p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT salary_tracker_private.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF p_month IS NULL OR p_month <> date_trunc('month',p_month)::date THEN RAISE EXCEPTION 'Choose a salary month'; END IF;
 WITH classified AS (
 SELECT r.*, CASE r.id WHEN '94a00501-8119-4338-b16d-6f5fee86e708'::uuid THEN 100000 WHEN '8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e'::uuid THEN 50000 END AS salary_amount,
 CASE r.id WHEN '94a00501-8119-4338-b16d-6f5fee86e708'::uuid THEN 3000 WHEN '8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e'::uuid THEN 2000 END AS charge_amount
 FROM public.provider_submission_requests r WHERE r.service_provider_id='102d02cd-b2ab-4e72-a1ca-cd32c6e8e893'::uuid AND r.request_type IN ('meal_plan','service_provider') AND r.description ~* '\mcooking[[:space:]]+food\M'
 ), items AS (
 SELECT r.id,r.invoice_number,r.paper_document_number,r.request_type,r.description,r.status,r.amount AS requested_amount,r.payout_status,r.created_at,
 coalesce(pay.total_paid,0) AS recorded_paid_amount,pay.last_paid_at,coalesce(pay.references,'[]'::jsonb) AS payment_references,
 r.salary_amount,r.charge_amount,
 CASE WHEN r.salary_amount IS NOT NULL AND r.status='paid' AND r.amount=r.salary_amount+r.charge_amount AND coalesce(r.payout_status,'') NOT IN ('failed','reversed','cancelled') AND pay.total_paid=r.salary_amount+r.charge_amount AND pay.month_paid=pay.total_paid AND pay.fully_paid THEN r.salary_amount ELSE 0 END AS paid_salary_amount,
 CASE WHEN r.salary_amount IS NULL OR (coalesce(pay.total_paid,0)>0 AND NOT (r.status='paid' AND r.amount=r.salary_amount+r.charge_amount AND pay.total_paid=r.salary_amount+r.charge_amount AND pay.month_paid=pay.total_paid AND pay.fully_paid AND coalesce(r.payout_status,'') NOT IN ('failed','reversed','cancelled'))) THEN true ELSE false END AS needs_review,
 'VND-00000016'::text AS vendor_number
 FROM classified r
 LEFT JOIN LATERAL (
 SELECT sum(i.amount) AS total_paid,sum(i.amount) FILTER (WHERE date_trunc('month',i.created_at AT TIME ZONE 'Africa/Kampala')::date=p_month) AS month_paid,
 max(i.created_at) AS last_paid_at,jsonb_agg(i.reference ORDER BY i.created_at) AS references,bool_and(pp.status='fully_paid') AS fully_paid
 FROM public.partial_payments pp JOIN public.partial_payment_installments i ON i.partial_payment_id=pp.id
 WHERE pp.source_type='provider' AND pp.source_id=r.id::text
 ) pay ON true
 WHERE date_trunc('month',r.created_at AT TIME ZONE 'Africa/Kampala')::date=p_month OR date_trunc('month',pay.last_paid_at AT TIME ZONE 'Africa/Kampala')::date=p_month
 ) SELECT coalesce(jsonb_agg(to_jsonb(items) ORDER BY created_at DESC,id),'[]'::jsonb) INTO result FROM items;
 RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.guard_patricia_salary_instalment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_count integer; v_name text; v_vendor_paid numeric; v_sources jsonb;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Salary tracker records are immutable'; END IF;
 IF NOT public.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF NEW.employee_id<>'0e2c7439-c3f4-4873-95e3-c45229c206bb'::uuid THEN RAISE EXCEPTION 'This tracker is only for Patricia'; END IF;
 IF NEW.amount<>50000 THEN RAISE EXCEPTION 'Each instalment must be UGX 50,000'; END IF;
 IF NEW.salary_month<>date_trunc('month',NEW.paid_on)::date OR NEW.paid_on>(now() AT TIME ZONE 'Africa/Kampala')::date THEN RAISE EXCEPTION 'Choose an actual paid date in the salary month'; END IF;
 IF length(btrim(NEW.payment_reference))<3 OR length(btrim(NEW.payment_reference))>120 OR length(NEW.notes)>1000 THEN RAISE EXCEPTION 'Provide a payment reference of 3–120 characters and notes up to 1,000 characters'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('patricia_salary:'||NEW.salary_month::text,0));
 v_sources:=salary_tracker_private.cooking_requests(NEW.salary_month);
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) source CROSS JOIN LATERAL jsonb_array_elements_text(source->'payment_references') ref WHERE lower(btrim(ref.value))=lower(btrim(NEW.payment_reference))) THEN RAISE EXCEPTION 'This payment is already linked from the vendor account'; END IF;
 SELECT coalesce(sum((source->>'paid_salary_amount')::numeric),0) INTO v_vendor_paid FROM jsonb_array_elements(v_sources) source;
 SELECT count(*) INTO v_count FROM public.patricia_salary_instalments WHERE salary_month=NEW.salary_month;
 IF v_count*50000+v_vendor_paid+NEW.amount>200000 THEN RAISE EXCEPTION 'UGX 200,000 monthly salary cap reached'; END IF;
 SELECT e.name INTO v_name FROM public.employees e WHERE e.auth_user_id=auth.uid();
 NEW.instalment_number:=v_count+1; NEW.recorded_by:=auth.uid(); NEW.recorded_by_name:=v_name; NEW.payment_reference:=btrim(NEW.payment_reference); NEW.created_at:=now();
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_patricia_salary_instalment() FROM PUBLIC,anon,authenticated;