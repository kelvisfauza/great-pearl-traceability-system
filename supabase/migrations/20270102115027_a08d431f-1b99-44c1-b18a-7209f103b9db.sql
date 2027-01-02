CREATE TABLE public.treasury_nightly_reconciliations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  run_date date NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'running',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  email_result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.treasury_nightly_reconciliations TO authenticated;
GRANT ALL ON public.treasury_nightly_reconciliations TO service_role;
ALTER TABLE public.treasury_nightly_reconciliations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators view nightly reconciliations"
  ON public.treasury_nightly_reconciliations FOR SELECT TO authenticated
  USING (public.is_current_user_admin());
CREATE OR REPLACE FUNCTION public.treasury_nightly_reconciliations_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER treasury_nightly_reconciliations_touch
  BEFORE UPDATE ON public.treasury_nightly_reconciliations
  FOR EACH ROW EXECUTE FUNCTION public.treasury_nightly_reconciliations_touch();