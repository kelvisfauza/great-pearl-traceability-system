ALTER TABLE public.sales_transactions ADD COLUMN IF NOT EXISTS client_op_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS sales_transactions_client_op_id_key ON public.sales_transactions (client_op_id) WHERE client_op_id IS NOT NULL;
COMMENT ON COLUMN public.sales_transactions.client_op_id IS 'Set by the phone for a sale kept offline, so the same sale sent twice is saved once.';