ALTER FUNCTION salary_tracker_private.cooking_requests(date) RENAME TO classified_cooking_requests;
REVOKE ALL ON FUNCTION salary_tracker_private.classified_cooking_requests(date) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION salary_tracker_private.cooking_requests(p_month date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v_requests jsonb; v_legacy jsonb;
BEGIN
 IF NOT salary_tracker_private.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 v_requests:=salary_tracker_private.classified_cooking_requests(p_month);
 SELECT coalesce(jsonb_agg(jsonb_build_object(
 'id',p.id,'invoice_number',p.notes,'paper_document_number',null,'request_type','vendor_payment','description',p.service_description,
 'status',p.yo_status,'requested_amount',p.amount,'recorded_paid_amount',CASE WHEN p.yo_status IN ('paid','success','cash') THEN p.amount ELSE 0 END,
 'salary_amount',null,'charge_amount',null,'paid_salary_amount',0,'payment_references',CASE WHEN p.yo_reference IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(p.yo_reference) END,
 'last_paid_at',CASE WHEN p.yo_status IN ('paid','success','cash') THEN p.created_at ELSE null END,'needs_review',true,'vendor_number','VND-00000016'
 ) ORDER BY p.created_at DESC,p.id),'[]'::jsonb) INTO v_legacy
 FROM public.service_provider_payments p
 WHERE vendor_accounts_private.match(p.receiver_name,p.receiver_phone)='102d02cd-b2ab-4e72-a1ca-cd32c6e8e893'::uuid
 AND p.service_description ~* '\mcooking[[:space:]]+food\M'
 AND date_trunc('month',p.created_at AT TIME ZONE 'Africa/Kampala')::date=p_month
 AND NOT EXISTS (SELECT 1 FROM public.provider_submission_requests r WHERE r.payout_record_id=p.id)
 AND NOT EXISTS (SELECT 1 FROM public.partial_payment_installments i JOIN public.partial_payments pp ON pp.id=i.partial_payment_id JOIN public.provider_submission_requests r ON r.id::text=pp.source_id AND pp.source_type='provider' WHERE r.service_provider_id='102d02cd-b2ab-4e72-a1ca-cd32c6e8e893'::uuid AND i.reference=p.yo_reference);
 RETURN v_requests||v_legacy;
END; $$;
REVOKE ALL ON FUNCTION salary_tracker_private.cooking_requests(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION salary_tracker_private.cooking_requests(date) TO authenticated;
CREATE OR REPLACE FUNCTION public.patricia_cooking_requests(p_month date) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$ SELECT salary_tracker_private.cooking_requests(p_month); $$;
REVOKE ALL ON FUNCTION public.patricia_cooking_requests(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.patricia_cooking_requests(date) TO authenticated;