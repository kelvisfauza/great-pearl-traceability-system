ALTER TABLE public.milling_transactions ADD COLUMN IF NOT EXISTS client_op_id uuid;
ALTER TABLE public.milling_customers ADD COLUMN IF NOT EXISTS client_op_id uuid;
ALTER TABLE public.quality_sampling_orders ADD COLUMN IF NOT EXISTS client_op_id uuid;
ALTER TABLE public.dispatch_monitoring_forms ADD COLUMN IF NOT EXISTS client_op_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS milling_transactions_client_op_id_key ON public.milling_transactions (client_op_id) WHERE client_op_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS milling_customers_client_op_id_key ON public.milling_customers (client_op_id) WHERE client_op_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS quality_sampling_orders_client_op_id_key ON public.quality_sampling_orders (client_op_id) WHERE client_op_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dispatch_monitoring_forms_client_op_id_key ON public.dispatch_monitoring_forms (client_op_id) WHERE client_op_id IS NOT NULL;

CREATE TABLE public.phone_kept_reports (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  device_id text NOT NULL CHECK (char_length(device_id) BETWEEN 1 AND 100),
  device_name text CHECK (device_name IS NULL OR char_length(device_name) <= 120),
  staff_email text NOT NULL,
  staff_name text,
  waiting integer NOT NULL DEFAULT 0 CHECK (waiting >= 0),
  needs_person integer NOT NULL DEFAULT 0 CHECK (needs_person >= 0),
  oldest_at timestamptz,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  reported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, device_id)
);
CREATE INDEX phone_kept_reports_reported_at_idx ON public.phone_kept_reports (reported_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.phone_kept_reports TO authenticated;
GRANT ALL ON public.phone_kept_reports TO service_role;
ALTER TABLE public.phone_kept_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "People manage their own phone report" ON public.phone_kept_reports
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Administrators read every phone report" ON public.phone_kept_reports
  FOR SELECT TO authenticated USING (public.is_current_user_admin());