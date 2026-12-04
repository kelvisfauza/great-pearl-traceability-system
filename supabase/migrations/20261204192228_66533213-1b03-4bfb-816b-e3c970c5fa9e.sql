CREATE OR REPLACE FUNCTION public.block_withdrawal_while_funding_wait()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type = 'Withdrawal Request' AND EXISTS (
    SELECT 1 FROM public.approval_requests a
    WHERE a.type = 'Withdrawal Request' AND a.status = 'Pending Funding'
      AND lower(a.requestedby) = lower(NEW.requestedby)
  ) THEN
    RAISE EXCEPTION 'You already have a withdrawal waiting for GosentePay to be funded. Wait until it is paid or cancelled.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_block_withdrawal_while_funding_wait ON public.approval_requests;
CREATE TRIGGER trg_block_withdrawal_while_funding_wait BEFORE INSERT ON public.approval_requests
FOR EACH ROW EXECUTE FUNCTION public.block_withdrawal_while_funding_wait();

CREATE OR REPLACE FUNCTION public.wake_gosente_funding_queue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(url:='https://pudfybkyfedeggmokhco.supabase.co/functions/v1/gosente-funding-queue',
    headers:=private_edge.header()||jsonb_build_object('Content-Type','application/json'),
    body:='{}'::jsonb, timeout_milliseconds:=120000);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_wake_gosente_funding_queue ON public.gosentepay_balance;
CREATE TRIGGER trg_wake_gosente_funding_queue AFTER UPDATE OF balance ON public.gosentepay_balance
FOR EACH ROW WHEN (NEW.balance IS DISTINCT FROM OLD.balance) EXECUTE FUNCTION public.wake_gosente_funding_queue();
REVOKE EXECUTE ON FUNCTION public.wake_gosente_funding_queue() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.block_withdrawal_while_funding_wait() FROM public, anon, authenticated;