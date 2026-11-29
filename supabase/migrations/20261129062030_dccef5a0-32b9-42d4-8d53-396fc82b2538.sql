CREATE OR REPLACE FUNCTION salary_tracker_private.classified_cooking_requests(p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT salary_tracker_private.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF p_month IS NULL OR p_month<>date_trunc('month',p_month)::date THEN RAISE EXCEPTION 'Choose a salary month'; END IF;
 WITH classified AS (
 SELECT r.*,CASE r.id WHEN '94a00501-8119-4338-b16d-6f5fee86e708'::uuid THEN 100000 WHEN '8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e'::uuid THEN 50000 END AS salary_amount,
 CASE r.id WHEN '94a00501-8119-4338-b16d-6f5fee86e708'::uuid THEN 3000 WHEN '8bfd9ee6-0881-4cdd-a6f5-47c64a19a36e'::uuid THEN 2000 END AS charge_amount
 FROM public.provider_submission_requests r WHERE r.service_provider_id='102d02cd-b2ab-4e72-a1ca-cd32c6e8e893'::uuid AND r.request_type IN ('meal_plan','service_provider') AND r.description ~* '\mcooking[[:space:]]+food\M'
 ),items AS (
 SELECT r.id,r.invoice_number,r.paper_document_number,r.request_type,r.description,r.status,r.amount AS requested_amount,r.payout_status,r.created_at,
 coalesce(pay.total_paid,0) AS recorded_paid_amount,pay.last_paid_at,coalesce(pay.references,'[]'::jsonb) AS payment_references,r.salary_amount,r.charge_amount,
 CASE WHEN r.salary_amount IS NOT NULL AND r.status='paid' AND r.amount=r.salary_amount+r.charge_amount AND coalesce(r.payout_status,'') NOT IN ('failed','reversed','cancelled') AND pay.total_paid=r.salary_amount+r.charge_amount AND pay.month_paid=pay.total_paid AND pay.fully_paid THEN r.salary_amount ELSE 0 END AS paid_salary_amount,
 CASE WHEN r.salary_amount IS NULL OR (coalesce(pay.total_paid,0)>0 AND NOT (r.status='paid' AND r.amount=r.salary_amount+r.charge_amount AND pay.total_paid=r.salary_amount+r.charge_amount AND pay.month_paid=pay.total_paid AND pay.fully_paid AND coalesce(r.payout_status,'') NOT IN ('failed','reversed','cancelled'))) THEN true ELSE false END AS needs_review,'VND-00000016'::text AS vendor_number
 FROM classified r LEFT JOIN LATERAL (
 SELECT sum(e.amount) AS total_paid,sum(e.amount) FILTER(WHERE date_trunc('month',e.paid_at AT TIME ZONE 'Africa/Kampala')::date=p_month) AS month_paid,max(e.paid_at) AS last_paid_at,jsonb_agg(e.reference ORDER BY e.paid_at) FILTER(WHERE e.reference IS NOT NULL) AS references,bool_and(e.final_paid) AS fully_paid
 FROM (
 SELECT i.amount,i.created_at AS paid_at,i.reference,pp.status='fully_paid' AS final_paid
 FROM public.partial_payments pp JOIN public.partial_payment_installments i ON i.partial_payment_id=pp.id WHERE pp.source_type='provider' AND pp.source_id=r.id::text
 UNION ALL
 SELECT CASE WHEN p.yo_status IN ('paid','success','cash') THEN p.amount ELSE 0 END,p.created_at,p.yo_reference,p.yo_status IN ('paid','success','cash')
 FROM public.service_provider_payments p WHERE p.id=r.payout_record_id AND NOT EXISTS(SELECT 1 FROM public.partial_payments pp WHERE pp.source_type='provider' AND pp.source_id=r.id::text)
 ) e
 ) pay ON true
 WHERE date_trunc('month',r.created_at AT TIME ZONE 'Africa/Kampala')::date=p_month OR date_trunc('month',pay.last_paid_at AT TIME ZONE 'Africa/Kampala')::date=p_month
 ) SELECT coalesce(jsonb_agg(to_jsonb(items) ORDER BY created_at DESC,id),'[]'::jsonb) INTO result FROM items;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION salary_tracker_private.classified_cooking_requests(date) FROM PUBLIC,anon,authenticated;