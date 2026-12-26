CREATE TABLE public.password_reset_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id uuid NOT NULL,
  auth_user_id uuid NOT NULL,
  email text NOT NULL,
  employee_name text,
  status text NOT NULL DEFAULT 'code_sent' CHECK (status IN ('code_sent','pending','approved','rejected','expired')),
  code_hash text,
  code_expires_at timestamptz,
  code_attempts integer NOT NULL DEFAULT 0,
  sealed_password text,
  requested_at timestamptz,
  decided_by text,
  decided_by_user_id uuid,
  decided_at timestamptz,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.password_reset_requests TO service_role;
ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to password resets" ON public.password_reset_requests FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);
CREATE INDEX password_reset_requests_status_idx ON public.password_reset_requests (status, requested_at DESC);
CREATE INDEX password_reset_requests_employee_idx ON public.password_reset_requests (employee_id, created_at DESC);
-- One waiting reset per person.
CREATE UNIQUE INDEX password_reset_requests_one_pending ON public.password_reset_requests (employee_id) WHERE status = 'pending';
CREATE TRIGGER update_password_reset_requests_updated_at BEFORE UPDATE ON public.password_reset_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();