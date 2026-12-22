ALTER TABLE public.price_approval_requests
  ADD COLUMN IF NOT EXISTS notify_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS notify_summary jsonb;

COMMENT ON COLUMN public.price_approval_requests.notify_claimed_at IS 'Set once when the price-approval-notify service takes on texting and emailing an approved request, so it is never sent twice.';
COMMENT ON COLUMN public.price_approval_requests.notify_summary IS 'What the price-approval-notify service sent for this request: counts of texts and emails accepted and not accepted.';