-- Run only against a fresh disposable staging database, never production.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA archive;
CREATE SCHEMA private_edge;
CREATE SCHEMA net;

CREATE TABLE public.treasury_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text,
  alert_type text NOT NULL,
  amount_required numeric,
  balance_at_alert numeric,
  message text NOT NULL,
  reference text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  notified_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text,
  requestedby_name text,
  requestedby text,
  details jsonb DEFAULT '{}'::jsonb,
  amount numeric,
  payout_status text,
  payout_provider text,
  payout_error text,
  payout_ref text,
  payout_attempted_at timestamptz
);
CREATE TABLE public.instant_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text,
  amount numeric,
  payout_status text,
  payment_provider text,
  payout_error text,
  payout_ref text,
  ledger_reference text,
  payout_attempted_at timestamptz
);
CREATE TABLE archive.money_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type text,
  requested_by text,
  amount numeric,
  payout_status text,
  payment_channel text,
  payout_error text,
  payout_ref text,
  request_ref text,
  payout_attempted_at timestamptz
);
CREATE TABLE net.http_calls(id bigint GENERATED ALWAYS AS IDENTITY, url text, body jsonb);
CREATE FUNCTION private_edge.header() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"Content-Type":"application/json"}'::jsonb $$;
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer)
RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO net.http_calls(url, body) VALUES (url, body);
  RETURN 1;
END;
$$;

\ir ../../supabase/migrations/20261214155144_f7067fe5-e982-4304-8e6e-67f51970fe37.sql
\ir ../../supabase/migrations/20261214155314_019f2bc6-51c8-41a7-b123-654aeb1f278f.sql
\ir ../../supabase/migrations/20261214155339_cdcd21c4-f0fc-404c-ad46-320414e841fe.sql

INSERT INTO public.approval_requests(id, type, requestedby_name, amount, payout_status, payout_provider, payout_ref)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Withdrawal Request', 'Example Employee', 30000, 'processing', 'gosente', 'TEST-AR-1'),
  ('22222222-2222-2222-2222-222222222222', 'Expense', 'Unrelated Expense', 40000, 'processing', 'gosente', 'TEST-EXP-1'),
  ('33333333-3333-3333-3333-333333333333', 'Withdrawal Request', 'Retry Example', 20000, 'processing', 'gosente', 'TEST-AR-2');
UPDATE public.approval_requests SET payout_status='failed', payout_error='Synthetic provider rejection'
WHERE id='11111111-1111-1111-1111-111111111111';
UPDATE public.approval_requests SET payout_error='Repeated callback with more detail'
WHERE id='11111111-1111-1111-1111-111111111111';
UPDATE public.approval_requests SET payout_status='processing', payout_ref='TEST-AR-1-RETRY'
WHERE id='11111111-1111-1111-1111-111111111111';
UPDATE public.approval_requests SET payout_status='failed', payout_error='Same open alert'
WHERE id='11111111-1111-1111-1111-111111111111';
UPDATE public.approval_requests SET payout_status='failed', payout_error='Not a withdrawal'
WHERE id='22222222-2222-2222-2222-222222222222';

UPDATE public.approval_requests SET payout_status='failed', payout_error='First synthetic attempt'
WHERE id='33333333-3333-3333-3333-333333333333';
UPDATE public.treasury_alerts SET resolved_at=now() WHERE metadata->>'source_id'='33333333-3333-3333-3333-333333333333';
UPDATE public.approval_requests SET payout_status='processing', payout_ref='TEST-AR-2-RETRY'
WHERE id='33333333-3333-3333-3333-333333333333';
UPDATE public.approval_requests SET payout_status='failed', payout_error='Second synthetic attempt after resolution'
WHERE id='33333333-3333-3333-3333-333333333333';

INSERT INTO public.instant_withdrawals(id, user_id, amount, payout_status, payment_provider, payout_ref)
VALUES ('44444444-4444-4444-4444-444444444444', 'legacy-user@example.test', 15000, 'pending_approval', 'yo', 'TEST-IW-1');
UPDATE public.instant_withdrawals SET payout_status='failed'
WHERE id='44444444-4444-4444-4444-444444444444';

INSERT INTO archive.money_requests(id, request_type, requested_by, amount, payout_status, payment_channel, request_ref)
VALUES
  ('55555555-5555-5555-5555-555555555555', 'withdrawal', 'archive-user@example.test', 10000, 'processing', 'MOBILE_MONEY', 'TEST-MR-1'),
  ('66666666-6666-6666-6666-666666666666', 'advance', 'advance-user@example.test', 50000, 'processing', 'MOBILE_MONEY', 'TEST-MR-2');
UPDATE archive.money_requests SET payout_status='failed', payout_error='Synthetic legacy failure'
WHERE id IN ('55555555-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666');

DO $$
BEGIN
  IF (SELECT count(*) FROM public.treasury_alerts WHERE alert_type='withdrawal_failed') <> 5 THEN
    RAISE EXCEPTION 'Expected five scoped failure alerts';
  END IF;
  IF (SELECT count(*) FROM public.treasury_alerts WHERE metadata->>'source_id'='11111111-1111-1111-1111-111111111111') <> 1 THEN
    RAISE EXCEPTION 'Repeated failure or retry duplicated an open alert';
  END IF;
  IF (SELECT count(*) FROM public.treasury_alerts WHERE metadata->>'source_id'='22222222-2222-2222-2222-222222222222' OR metadata->>'source_id'='66666666-6666-6666-6666-666666666666') <> 0 THEN
    RAISE EXCEPTION 'A non-withdrawal record created an alert';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.treasury_alerts WHERE message LIKE '%Example Employee%UGX 30,000%gosente%TEST-AR-1%refund%') THEN
    RAISE EXCEPTION 'Alert omitted employee, amount, provider, reference or refund instruction';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.treasury_alerts WHERE metadata->>'source_id'='44444444-4444-4444-4444-444444444444' AND message LIKE '%confirm the provider outcome%') THEN
    RAISE EXCEPTION 'Missing-error failure was falsely treated as provider-confirmed';
  END IF;
  IF (SELECT count(*) FROM net.http_calls WHERE body='{"notifications_only":true}'::jsonb) <> 5 THEN
    RAISE EXCEPTION 'Each new alert should wake one notification-only pass';
  END IF;
END $$;

DO $$
DECLARE claimed integer;
BEGIN
  SELECT count(*) INTO claimed FROM public.claim_treasury_alert_notifications(20);
  IF claimed <> 4 THEN RAISE EXCEPTION 'Expected four unresolved alerts in first claim, got %', claimed; END IF;
  IF (SELECT count(*) FROM public.treasury_alerts WHERE notification_claimed_at IS NOT NULL AND notification_attempts=1 AND notified_at IS NULL) <> 4 THEN
    RAISE EXCEPTION 'Claim did not lease the alerts without acknowledging delivery';
  END IF;
  SELECT count(*) INTO claimed FROM public.claim_treasury_alert_notifications(20);
  IF claimed <> 0 THEN RAISE EXCEPTION 'Concurrent claim duplicated alerts'; END IF;

  UPDATE public.treasury_alerts SET notification_claimed_at=NULL, notification_last_error='Synthetic total delivery failure'
  WHERE notification_claimed_at IS NOT NULL;
  SELECT count(*) INTO claimed FROM public.claim_treasury_alert_notifications(20);
  IF claimed <> 4 THEN RAISE EXCEPTION 'Failed delivery did not become claimable again'; END IF;
  IF (SELECT min(notification_attempts) FROM public.treasury_alerts WHERE notification_claimed_at IS NOT NULL) <> 2 THEN
    RAISE EXCEPTION 'Notification attempts were not counted';
  END IF;

  UPDATE public.treasury_alerts SET notified_at=now(), notification_claimed_at=NULL
  WHERE notification_claimed_at IS NOT NULL;
  SELECT count(*) INTO claimed FROM public.claim_treasury_alert_notifications(20);
  IF claimed <> 0 THEN RAISE EXCEPTION 'Delivered alerts were claimed again'; END IF;
END $$;

CREATE OR REPLACE FUNCTION net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer)
RETURNS bigint LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic wake failure'; END; $$;
INSERT INTO public.approval_requests(id, type, requestedby_name, amount, payout_status)
VALUES ('77777777-7777-7777-7777-777777777777', 'Withdrawal Request', 'Wake Failure Example', 5000, 'processing');
UPDATE public.approval_requests SET payout_status='failed', payout_error='Synthetic final failure'
WHERE id='77777777-7777-7777-7777-777777777777';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.approval_requests WHERE id='77777777-7777-7777-7777-777777777777' AND payout_status='failed') THEN
    RAISE EXCEPTION 'Wake failure blocked the withdrawal status update';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.treasury_alerts WHERE metadata->>'source_id'='77777777-7777-7777-7777-777777777777') THEN
    RAISE EXCEPTION 'Wake failure rolled back the saved Treasury alert';
  END IF;
END $$;

SELECT 'PASS: scoped final-failure alerts, dedupe, immediate wake, leased claims, failed-delivery retry and wake-failure preservation' AS result;
