ALTER TABLE public.treasury_alerts
  ADD COLUMN IF NOT EXISTS notification_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS notification_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notification_last_error text;

CREATE OR REPLACE FUNCTION public.claim_treasury_alert_notifications(p_limit integer DEFAULT 20)
RETURNS SETOF public.treasury_alerts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  RETURN QUERY
  WITH claimed AS (
    SELECT id FROM public.treasury_alerts
    WHERE notified_at IS NULL
      AND resolved_at IS NULL
      AND (notification_claimed_at IS NULL OR notification_claimed_at < now() - interval '15 minutes')
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50)
  ), updated AS (
    UPDATE public.treasury_alerts AS t
    SET notification_claimed_at = now(),
        notification_attempts = COALESCE(t.notification_attempts, 0) + 1
    FROM claimed
    WHERE t.id = claimed.id
    RETURNING t.*
  )
  SELECT * FROM updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_treasury_alert_notifications(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_treasury_alert_notifications(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.record_withdrawal_failure_treasury_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row jsonb := to_jsonb(NEW);
  v_source_id text := v_row->>'id';
  v_name text;
  v_provider text;
  v_reason text;
  v_reference text;
  v_amount numeric;
BEGIN
  IF NEW.payout_status IS DISTINCT FROM 'failed' OR OLD.payout_status = 'failed' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.treasury_alerts
    WHERE alert_type = 'withdrawal_failed'
      AND metadata->>'source_table' = TG_TABLE_NAME
      AND metadata->>'source_id' = v_source_id
      AND resolved_at IS NULL
  ) THEN
    RETURN NEW;
  END IF;

  v_name := COALESCE(
    NULLIF(v_row->>'requestedby_name', ''),
    NULLIF(v_row#>>'{details,recipient_name}', ''),
    NULLIF(v_row#>>'{details,employee_name}', ''),
    NULLIF(v_row->>'user_name', ''),
    NULLIF(v_row->>'requestedby', ''),
    NULLIF(v_row->>'user_id', ''),
    'Staff member'
  );
  v_provider := COALESCE(
    NULLIF(v_row->>'payout_provider', ''),
    NULLIF(v_row->>'payment_provider', ''),
    NULLIF(v_row->>'payment_channel', ''),
    'payment provider'
  );
  v_reason := left(COALESCE(NULLIF(v_row->>'payout_error', ''), 'The withdrawal was marked failed; confirm the provider outcome and refund before any retry.'), 400);
  v_reference := COALESCE(
    NULLIF(v_row->>'payout_ref', ''),
    NULLIF(v_row->>'ledger_reference', ''),
    NULLIF(v_row->>'request_ref', ''),
    v_source_id
  );
  v_amount := COALESCE(NULLIF(v_row->>'amount', '')::numeric, 0);

  BEGIN
    INSERT INTO public.treasury_alerts (
      account_code, alert_type, amount_required, balance_at_alert,
      message, reference, metadata
    ) VALUES (
      NULL, 'withdrawal_failed', NULL, NULL,
      format(
        'Withdrawal failed for %s: UGX %s via %s. Reason: %s Ref: %s. Check the recorded wallet refund before Finance retries.',
        v_name, trim(to_char(v_amount, 'FM999,999,999,999')), v_provider, v_reason, v_reference
      ),
      v_reference,
      jsonb_build_object(
        'source_table', TG_TABLE_NAME,
        'source_id', v_source_id,
        'provider', v_provider,
        'payout_reference', v_reference,
        'failure_reason', v_reason,
        'payout_attempted_at', v_row->>'payout_attempted_at',
        'requires_refund_check', true
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Could not record failed-withdrawal Treasury alert for %/%: %', TG_TABLE_NAME, v_source_id, SQLERRM;
    RETURN NEW;
  END;

  BEGIN
    PERFORM net.http_post(
      url := 'https://pudfybkyfedeggmokhco.supabase.co/functions/v1/treasury-monitor',
      headers := private_edge.header() || '{"Content-Type":"application/json"}'::jsonb,
      body := '{"notifications_only":true}'::jsonb,
      timeout_milliseconds := 30000
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Failed-withdrawal alert was saved but its immediate Treasury notification could not be started: %', SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_withdrawal_failure_treasury_alert() FROM PUBLIC, anon, authenticated;