CREATE OR REPLACE FUNCTION public.wake_loyalty_arrears_notices(p_run_id uuid) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request_id bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.loyalty_arrears_runs WHERE id=p_run_id AND status='credited') OR NOT EXISTS(SELECT 1 FROM public.loyalty_arrears_receipts WHERE run_id=p_run_id AND email_state='pending' AND sms_state='pending') THEN RETURN NULL; END IF;
 request_id:=net.http_post(url:='https://pudfybkyfedeggmokhco.supabase.co/functions/v1/loyalty-arrears-notify',headers:=private_edge.header()||'{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('run_id',p_run_id),timeout_milliseconds:=60000);
 INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by) VALUES('loyalty_arrears_notice_dispatch','loyalty_arrears_runs',p_run_id::text,jsonb_build_object('http_request_id',request_id),'Dispatch saved-credit receipts only; no payout or uncertain-delivery retry','trusted loyalty notification worker');
 RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION public.wake_loyalty_arrears_notices(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wake_loyalty_arrears_notices(uuid) TO service_role;