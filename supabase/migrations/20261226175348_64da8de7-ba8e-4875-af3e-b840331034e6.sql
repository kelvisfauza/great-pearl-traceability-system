CREATE TABLE public.staff_onboarding (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id uuid NOT NULL UNIQUE,
  auth_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'required' CHECK (status IN ('required','submitted','sent_back','approved')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz,
  reviewed_by text,
  reviewed_by_user_id uuid,
  reviewed_at timestamptz,
  review_note text,
  lessons_done text[] NOT NULL DEFAULT '{}',
  training_completed_at timestamptz,
  job_application_id uuid,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_onboarding TO service_role;
ALTER TABLE public.staff_onboarding ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to staff onboarding" ON public.staff_onboarding FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);
CREATE INDEX staff_onboarding_auth_user_idx ON public.staff_onboarding (auth_user_id);
CREATE INDEX staff_onboarding_status_idx ON public.staff_onboarding (status, submitted_at DESC);
CREATE TRIGGER update_staff_onboarding_updated_at BEFORE UPDATE ON public.staff_onboarding FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();