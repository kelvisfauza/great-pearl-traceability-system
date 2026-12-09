CREATE TABLE public.sms_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_phone text NOT NULL,
  message_type text,
  message_preview text,
  route text,
  rule_decision text NOT NULL,
  rule_reason text,
  ai_importance text,
  ai_repeat boolean,
  ai_suggested_route text,
  ai_reason text,
  ai_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_evaluations_created_idx ON public.sms_evaluations(created_at DESC);
CREATE INDEX sms_evaluations_phone_idx ON public.sms_evaluations(recipient_phone, created_at DESC);
GRANT SELECT ON public.sms_evaluations TO authenticated;
GRANT ALL ON public.sms_evaluations TO service_role;
ALTER TABLE public.sms_evaluations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators view message checks" ON public.sms_evaluations FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE INDEX IF NOT EXISTS sms_logs_phone_created_idx ON public.sms_logs(recipient_phone, created_at DESC);