CREATE TABLE public.contact_chats (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  visitor_name text NOT NULL,
  visitor_email text NOT NULL,
  token_hash text NOT NULL,
  source text NOT NULL DEFAULT 'web',
  status text NOT NULL DEFAULT 'open',
  ip_hash text,
  handled_by text,
  last_sender text NOT NULL DEFAULT 'visitor',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.contact_chats TO authenticated;
GRANT ALL ON public.contact_chats TO service_role;
ALTER TABLE public.contact_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators view contact chats" ON public.contact_chats FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE POLICY "Administrators update contact chats" ON public.contact_chats FOR UPDATE TO authenticated USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE INDEX contact_chats_recent_idx ON public.contact_chats (last_message_at DESC);
CREATE INDEX contact_chats_ip_idx ON public.contact_chats (ip_hash, created_at DESC);

CREATE TABLE public.contact_chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES public.contact_chats(id) ON DELETE CASCADE,
  sender text NOT NULL,
  admin_name text,
  admin_user_id uuid,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.contact_chat_messages TO authenticated;
GRANT ALL ON public.contact_chat_messages TO service_role;
ALTER TABLE public.contact_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators view contact chat messages" ON public.contact_chat_messages FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE POLICY "Administrators reply to contact chats" ON public.contact_chat_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_current_user_admin() AND sender = 'admin' AND admin_user_id = auth.uid());
CREATE INDEX contact_chat_messages_chat_idx ON public.contact_chat_messages (chat_id, created_at);

CREATE OR REPLACE FUNCTION public.contact_chat_message_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.sender NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'Unknown sender' USING ERRCODE = 'P0001';
  END IF;
  IF length(btrim(NEW.body)) = 0 OR length(NEW.body) > 2000 THEN
    RAISE EXCEPTION 'Write a message of up to 2,000 characters' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_chats c WHERE c.id = NEW.chat_id AND c.status = 'open') THEN
    RAISE EXCEPTION 'This conversation is closed' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.contact_chat_message_check() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER contact_chat_message_check BEFORE INSERT ON public.contact_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.contact_chat_message_check();

CREATE OR REPLACE FUNCTION public.contact_chat_message_touch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.contact_chats
     SET last_message_at = NEW.created_at, last_sender = NEW.sender, updated_at = now(),
         handled_by = CASE WHEN NEW.sender = 'admin' THEN COALESCE(NEW.admin_name, handled_by) ELSE handled_by END
   WHERE id = NEW.chat_id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.contact_chat_message_touch() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER contact_chat_message_touch AFTER INSERT ON public.contact_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.contact_chat_message_touch();