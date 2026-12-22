CREATE TABLE public.phone_approval_prompts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  ref text NOT NULL,
  title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  opened_at timestamptz
);
CREATE INDEX phone_approval_prompts_waiting ON public.phone_approval_prompts (user_id, created_at DESC) WHERE opened_at IS NULL;

GRANT SELECT, INSERT, UPDATE ON public.phone_approval_prompts TO authenticated;
GRANT ALL ON public.phone_approval_prompts TO service_role;

ALTER TABLE public.phone_approval_prompts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own approval prompts are readable" ON public.phone_approval_prompts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Own approval prompts can be created" ON public.phone_approval_prompts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Own approval prompts can be marked opened" ON public.phone_approval_prompts
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- The phone is nudged the moment a prompt is saved; a failed nudge never stops the save.
CREATE OR REPLACE FUNCTION public.doorbell_approval_prompt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY[NEW.user_id], 'approval_prompts_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.doorbell_approval_prompt() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER doorbell_approval_prompt AFTER INSERT ON public.phone_approval_prompts
  FOR EACH ROW EXECUTE FUNCTION public.doorbell_approval_prompt();