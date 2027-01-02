CREATE OR REPLACE FUNCTION public.finance_switch_blocking()
RETURNS TABLE(request_id text, staff_name text, amount numeric, since timestamptz, expires_at timestamptz, reason text, kind text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT a.id::text, COALESCE(NULLIF(a.requestedby_name, ''), a.requestedby), a.amount,
         CASE WHEN a.status = 'Pending Funding' THEN COALESCE(NULLIF(a.details->'funding_wait'->>'since', '')::timestamptz, a.created_at)
              ELSE NULLIF(a.details->'finance_switch'->>'since', '')::timestamptz END,
         CASE WHEN a.status = 'Pending Funding' THEN COALESCE(NULLIF(a.details->'funding_wait'->>'expires_at', '')::timestamptz, a.created_at + interval '12 hours')
              ELSE NULLIF(a.details->'finance_switch'->>'expires_at', '')::timestamptz END,
         CASE WHEN a.status = 'Pending Funding' THEN 'Waiting for the payout account to be funded'
              ELSE left(COALESCE(a.details->'finance_switch'->>'reason', a.payout_error, ''), 200) END,
         CASE WHEN a.status = 'Pending Funding' THEN 'funding' ELSE 'refused' END
  FROM public.approval_requests a
  WHERE a.type = 'Withdrawal Request'
    AND (
      (a.status = 'Pending Funding'
        AND COALESCE(NULLIF(a.details->'funding_wait'->>'expires_at', '')::timestamptz, a.created_at + interval '12 hours') > now())
      OR (a.status = 'Approved' AND a.payout_status = 'failed'
        AND a.details->'finance_switch'->>'state' = 'waiting'
        AND NULLIF(a.details->'finance_switch'->>'expires_at', '')::timestamptz > now())
    )
  ORDER BY a.created_at
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.finance_switch_blocking() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_switch_blocking() TO service_role;

CREATE OR REPLACE FUNCTION public.finance_switch_on()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT setting_value->>'finance_switch' FROM public.system_settings WHERE setting_key = 'automation_controls' LIMIT 1), 'true') <> 'false';
$$;
REVOKE ALL ON FUNCTION public.finance_switch_on() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_switch_on() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.finance_switch_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  b record;
  v_on boolean := public.finance_switch_on();
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO b FROM public.finance_switch_blocking();
  IF NOT FOUND OR NOT v_on THEN
    RETURN jsonb_build_object('on', v_on, 'paused', false);
  END IF;
  IF public.is_current_user_admin() THEN
    RETURN jsonb_build_object('on', true, 'paused', true, 'until', b.expires_at, 'since', b.since,
      'staff_name', b.staff_name, 'amount', b.amount, 'reason', b.reason, 'kind', b.kind);
  END IF;
  RETURN jsonb_build_object('on', true, 'paused', true, 'until', b.expires_at);
END;
$$;
REVOKE ALL ON FUNCTION public.finance_switch_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_switch_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.block_withdrawal_while_funding_wait()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.type IS DISTINCT FROM 'Withdrawal Request' THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.approval_requests a
    WHERE a.type = 'Withdrawal Request' AND a.status = 'Pending Funding'
      AND lower(a.requestedby) = lower(NEW.requestedby)
  ) THEN
    RAISE EXCEPTION 'You already have a withdrawal waiting to be sent. Wait until it is paid or cancelled.' USING ERRCODE = 'P0001';
  END IF;
  -- Finance switch: one payout still waiting to be paid pauses new requests for everyone.
  IF public.finance_switch_on() AND EXISTS (SELECT 1 FROM public.finance_switch_blocking()) THEN
    RAISE EXCEPTION 'Withdrawals are paused for a short while because an earlier payment is still being completed. Please try again later.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $function$;