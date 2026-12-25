CREATE TABLE public.chat_preferences (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  muted boolean NOT NULL DEFAULT false,
  cleared_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX chat_preferences_user_id_idx ON public.chat_preferences (user_id);
GRANT SELECT, INSERT, UPDATE ON public.chat_preferences TO authenticated;
GRANT ALL ON public.chat_preferences TO service_role;
ALTER TABLE public.chat_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chat_preferences_select_own" ON public.chat_preferences FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "chat_preferences_insert_own" ON public.chat_preferences FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND public.is_conversation_member(conversation_id));
CREATE POLICY "chat_preferences_update_own" ON public.chat_preferences FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND public.is_conversation_member(conversation_id));