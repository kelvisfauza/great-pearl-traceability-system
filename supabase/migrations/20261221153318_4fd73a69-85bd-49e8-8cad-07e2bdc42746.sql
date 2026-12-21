-- Which ringing channel this phone's installed app has, so a newer app rings with the newer, louder ringtone.
ALTER TABLE public.device_tokens ADD COLUMN IF NOT EXISTS ring_channel text;

-- Each signed-in person may listen only to their own doorbell topic.
CREATE POLICY "phone_doorbell_own_topic" ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.topic() = 'user:' || (SELECT auth.uid())::text);

-- Rings the doorbell of each person. It carries no data, and it never stops the save that caused it.
CREATE OR REPLACE FUNCTION public.ring_doorbell(_users uuid[], _event text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE _user uuid;
BEGIN
  FOR _user IN SELECT DISTINCT person FROM unnest(_users) AS person WHERE person IS NOT NULL LOOP
    BEGIN
      PERFORM realtime.send('{}'::jsonb, _event, 'user:' || _user::text, true);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.ring_doorbell(uuid[], text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.doorbell_messages_inserted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY(
    SELECT DISTINCT p.user_id FROM changed c
    JOIN public.conversation_participants p ON p.conversation_id = c.conversation_id), 'messages_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;

-- A message being read tells its sender, so the "read" mark appears at once. Other edits ring nobody.
CREATE OR REPLACE FUNCTION public.doorbell_messages_read()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY(
    SELECT DISTINCT n.sender_id FROM changed n
    JOIN before o ON o.id = n.id
    WHERE o.read_at IS NULL AND n.read_at IS NOT NULL), 'messages_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.doorbell_call_sessions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY[NEW.caller_id, NEW.callee_id], 'call_sessions_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.doorbell_group_call_participants()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.ring_doorbell(ARRAY(
    SELECT DISTINCT p.user_id FROM public.group_call_participants p
    WHERE p.call_id IN (SELECT c.call_id FROM changed c)), 'group_call_participants_changed');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.doorbell_messages_inserted(), public.doorbell_messages_read(), public.doorbell_call_sessions(), public.doorbell_group_call_participants() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER doorbell_messages_inserted AFTER INSERT ON public.messages
  REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.doorbell_messages_inserted();
CREATE TRIGGER doorbell_messages_read AFTER UPDATE ON public.messages
  REFERENCING OLD TABLE AS before NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.doorbell_messages_read();
CREATE TRIGGER doorbell_call_sessions AFTER INSERT OR UPDATE ON public.call_sessions
  FOR EACH ROW EXECUTE FUNCTION public.doorbell_call_sessions();
CREATE TRIGGER doorbell_group_participants_inserted AFTER INSERT ON public.group_call_participants
  REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.doorbell_group_call_participants();
CREATE TRIGGER doorbell_group_participants_updated AFTER UPDATE ON public.group_call_participants
  REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION public.doorbell_group_call_participants();