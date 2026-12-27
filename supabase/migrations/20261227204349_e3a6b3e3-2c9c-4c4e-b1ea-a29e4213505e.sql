CREATE TABLE public.chat_blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid(),
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT chat_blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX chat_blocks_blocked_id_idx ON public.chat_blocks (blocked_id);
GRANT SELECT, INSERT, DELETE ON public.chat_blocks TO authenticated;
GRANT ALL ON public.chat_blocks TO service_role;
ALTER TABLE public.chat_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chat_blocks_select_involved" ON public.chat_blocks FOR SELECT TO authenticated USING (blocker_id = (select auth.uid()) OR blocked_id = (select auth.uid()));
CREATE POLICY "chat_blocks_insert_own" ON public.chat_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = (select auth.uid()));
CREATE POLICY "chat_blocks_delete_own" ON public.chat_blocks FOR DELETE TO authenticated USING (blocker_id = (select auth.uid()));

CREATE TABLE public.message_reports (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  reporter_id uuid NOT NULL DEFAULT auth.uid(),
  reported_user_id uuid,
  reason text NOT NULL CHECK (reason IN ('abusive', 'harassment', 'inappropriate', 'spam', 'other')),
  message_text text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_id)
);
CREATE INDEX message_reports_status_idx ON public.message_reports (status, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.message_reports TO authenticated;
GRANT ALL ON public.message_reports TO service_role;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "message_reports_select_own_or_admin" ON public.message_reports FOR SELECT TO authenticated USING (reporter_id = (select auth.uid()) OR public.is_current_user_admin());
CREATE POLICY "message_reports_insert_own" ON public.message_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = (select auth.uid()) AND public.is_conversation_member(conversation_id));
CREATE POLICY "message_reports_update_admin" ON public.message_reports FOR UPDATE TO authenticated USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE TRIGGER message_reports_updated_at BEFORE UPDATE ON public.message_reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();