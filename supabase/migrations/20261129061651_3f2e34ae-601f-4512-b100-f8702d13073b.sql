CREATE OR REPLACE FUNCTION salary_tracker_private.cooking_requests(p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT salary_tracker_private.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF p_month IS NULL OR p_month <> date_trunc('month',p_month)::date THEN RAISE EXCEPTION 'Choose a salary month'; END IF;
 WITH items AS (
 SELECT r.id, r.invoice_number, r.paper_document_number, r.request_type, r.description, r.status, r.amount AS requested_amount,
 r.payout_status, r.created_at, coalesce(pay.paid_amount,0) AS recorded_paid_amount, pay.last_paid_at,
 coalesce(pay.references,'[]'::jsonb) AS payment_references,
 'VND-00000016'::text AS vendor_number
 FROM public.provider_submission_requests r
 LEFT JOIN LATERAL (
  SELECT sum(i.amount) AS paid_amount,max(i.created_at) AS last_paid_at,jsonb_agg(i.reference ORDER BY i.created_at) AS references
  FROM public.partial_payments pp JOIN public.partial_payment_installments i ON i.partial_payment_id=pp.id
  WHERE pp.source_type='provider' AND pp.source_id=r.id::text
 ) pay ON true
 WHERE r.service_provider_id='102d02cd-b2ab-4e72-a1ca-cd32c6e8e893'::uuid
 AND r.request_type IN ('meal_plan','service_provider')
 AND r.description ~* '\mcooking[[:space:]]+food\M'
 AND (date_trunc('month',r.created_at AT TIME ZONE 'Africa/Kampala')::date=p_month
 OR date_trunc('month',pay.last_paid_at AT TIME ZONE 'Africa/Kampala')::date=p_month)
 ) SELECT coalesce(jsonb_agg(to_jsonb(items) ORDER BY created_at DESC,id),'[]'::jsonb) INTO result FROM items;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION salary_tracker_private.cooking_requests(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION salary_tracker_private.cooking_requests(date) TO authenticated;
CREATE OR REPLACE FUNCTION public.patricia_cooking_requests(p_month date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$ SELECT salary_tracker_private.cooking_requests(p_month); $$;
REVOKE ALL ON FUNCTION public.patricia_cooking_requests(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patricia_cooking_requests(date) TO authenticated;