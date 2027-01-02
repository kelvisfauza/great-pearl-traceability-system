ALTER TABLE public.contact_chats
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'assistant',
  ADD COLUMN IF NOT EXISTS closed_by text,
  ADD COLUMN IF NOT EXISTS close_reason text,
  ADD COLUMN IF NOT EXISTS summary text;
ALTER TABLE public.contact_chat_messages ADD COLUMN IF NOT EXISTS event text;

-- Conversations from before the assistant: already with a person, or waiting for one.
UPDATE public.contact_chats SET stage = CASE WHEN handled_by IS NOT NULL THEN 'joined' ELSE 'waiting' END WHERE stage = 'assistant';

CREATE OR REPLACE FUNCTION public.contact_chat_admin_name()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE((SELECT NULLIF(btrim(e.name), '') FROM public.employees e WHERE e.auth_user_id = auth.uid() LIMIT 1), 'An administrator')
$function$;
REVOKE ALL ON FUNCTION public.contact_chat_admin_name() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_chat_admin_name() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.contact_chat_message_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_name text;
BEGIN
  IF NEW.sender NOT IN ('visitor', 'admin', 'bot', 'system') THEN
    RAISE EXCEPTION 'Unknown sender' USING ERRCODE = 'P0001';
  END IF;
  IF length(btrim(NEW.body)) = 0 OR length(NEW.body) > 2000 THEN
    RAISE EXCEPTION 'Write a message of up to 2,000 characters' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_chats c WHERE c.id = NEW.chat_id AND c.status = 'open') THEN
    RAISE EXCEPTION 'This conversation is closed' USING ERRCODE = 'P0001';
  END IF;
  -- An administrator's first reply joins the chat, and the visitor is told who joined before the reply appears.
  IF NEW.sender = 'admin' AND NEW.admin_user_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.contact_chat_messages m WHERE m.chat_id = NEW.chat_id AND m.event = 'joined' AND m.admin_user_id = NEW.admin_user_id) THEN
    v_name := COALESCE(NULLIF(btrim(NEW.admin_name), ''), 'An administrator');
    INSERT INTO public.contact_chat_messages (chat_id, sender, admin_name, admin_user_id, body, event, created_at)
    VALUES (NEW.chat_id, 'system', v_name, NEW.admin_user_id, split_part(v_name, ' ', 1) || ' has joined the chat.', 'joined', clock_timestamp());
    UPDATE public.contact_chats SET stage = 'joined', handled_by = COALESCE(handled_by, v_name) WHERE id = NEW.chat_id;
    NEW.created_at := clock_timestamp();
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.contact_chat_message_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.contact_chats
     SET last_message_at = NEW.created_at,
         last_sender = CASE WHEN NEW.sender = 'system' THEN last_sender ELSE NEW.sender END,
         updated_at = now(),
         handled_by = CASE WHEN NEW.sender = 'admin' THEN COALESCE(NEW.admin_name, handled_by) ELSE handled_by END
   WHERE id = NEW.chat_id;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.contact_chat_join(p_chat_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_status text; v_name text;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only administrators can join a contact chat');
  END IF;
  SELECT status INTO v_status FROM public.contact_chats WHERE id = p_chat_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'That conversation was not found'); END IF;
  IF v_status <> 'open' THEN RETURN jsonb_build_object('ok', false, 'error', 'This conversation has ended'); END IF;
  IF EXISTS (SELECT 1 FROM public.contact_chat_messages m WHERE m.chat_id = p_chat_id AND m.event = 'joined' AND m.admin_user_id = auth.uid()) THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  v_name := public.contact_chat_admin_name();
  INSERT INTO public.contact_chat_messages (chat_id, sender, admin_name, admin_user_id, body, event, created_at)
  VALUES (p_chat_id, 'system', v_name, auth.uid(), split_part(v_name, ' ', 1) || ' has joined the chat.', 'joined', clock_timestamp());
  UPDATE public.contact_chats SET stage = 'joined', handled_by = COALESCE(handled_by, v_name), updated_at = now() WHERE id = p_chat_id;
  RETURN jsonb_build_object('ok', true, 'name', v_name);
END $function$;
REVOKE ALL ON FUNCTION public.contact_chat_join(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_chat_join(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.contact_chat_close(p_chat_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_status text; v_name text; v_first text; v_ticket text;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only administrators can end a contact chat');
  END IF;
  IF p_reason NOT IN ('inactivity', 'resolved') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Choose why the chat is ending');
  END IF;
  SELECT status INTO v_status FROM public.contact_chats WHERE id = p_chat_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'That conversation was not found'); END IF;
  IF v_status <> 'open' THEN RETURN jsonb_build_object('ok', false, 'error', 'This conversation has already ended'); END IF;
  v_name := public.contact_chat_admin_name();
  v_first := split_part(v_name, ' ', 1);
  v_ticket := 'CH-' || upper(left(p_chat_id::text, 8));
  INSERT INTO public.contact_chat_messages (chat_id, sender, admin_name, admin_user_id, body, event, created_at)
  VALUES (p_chat_id, 'system', v_name, auth.uid(),
    CASE WHEN p_reason = 'inactivity'
      THEN 'This chat has been ended by ' || v_first || ' due to inactivity. Ticket ' || v_ticket || ' is closed. You can start a new chat any time you need help.'
      ELSE 'This chat has been ended by ' || v_first || '. Ticket ' || v_ticket || ' is closed. You can start a new chat any time you need help.' END,
    'ended', clock_timestamp());
  UPDATE public.contact_chats SET status = 'closed', closed_at = now(), closed_by = v_name, close_reason = p_reason, updated_at = now() WHERE id = p_chat_id;
  RETURN jsonb_build_object('ok', true, 'ticket', v_ticket, 'closed_by', v_name);
END $function$;
REVOKE ALL ON FUNCTION public.contact_chat_close(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_chat_close(uuid, text) TO authenticated;