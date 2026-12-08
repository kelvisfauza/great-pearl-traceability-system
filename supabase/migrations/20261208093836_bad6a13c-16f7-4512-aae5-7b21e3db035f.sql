DO $$ DECLARE evidence jsonb; fixed jsonb; r public.loyalty_arrears_receipts%ROWTYPE; count_reset integer:=0; BEGIN
 SELECT h.content::jsonb INTO evidence FROM net._http_response h WHERE h.id=717377 AND h.status_code=200;
 IF evidence IS NULL OR evidence->'diagnostics'->0->>'status'<>'401' OR evidence->'diagnostics'->1->>'status'<>'401' THEN RAISE EXCEPTION 'Authorization-rejection evidence missing; do not resend'; END IF;
 SELECT h.content::jsonb INTO fixed FROM net._http_response h WHERE h.id=717400 AND h.status_code=200;
 IF fixed IS NULL OR fixed->'diagnostics'->1->>'status'<>'400' OR fixed->'diagnostics'->1->>'reason'<>'templateName is required' THEN RAISE EXCEPTION 'Corrected connection is not verified'; END IF;
 FOR r IN SELECT * FROM public.loyalty_arrears_receipts WHERE run_id='b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81' AND email_state='uncertain' AND sms_state='uncertain' FOR UPDATE LOOP
  IF EXISTS(SELECT 1 FROM public.sent_emails_log WHERE idempotency_key='loyalty-arrears-email-'||r.id::text) OR EXISTS(SELECT 1 FROM public.sms_logs WHERE request_id=r.id::text) THEN RAISE EXCEPTION 'Outbound evidence exists for %; do not resend',r.id; END IF;
  INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by) VALUES('loyalty_notice_authorization_recovery','loyalty_arrears_receipts',r.id::text,jsonb_build_object('prior_email_result',r.email_result,'prior_sms_result',r.sms_result,'rejected_connection_diagnostic',717377,'verified_connection_diagnostic',717400),'Initial calls omitted Authorization and were rejected before dispatch; no matching outbound logs; retry confirmations only','Fauza Kelvis — owner-authorized loyalty confirmation recovery');
  UPDATE public.loyalty_arrears_receipts SET email_state='pending',sms_state='pending',claimed_at=NULL WHERE id=r.id;
  count_reset:=count_reset+1;
 END LOOP;
 IF count_reset<>15 THEN RAISE EXCEPTION 'Unexpected confirmation recovery count'; END IF;
 PERFORM public.wake_loyalty_arrears_notices('b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81');
END $$;