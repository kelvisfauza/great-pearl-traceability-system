CREATE OR REPLACE FUNCTION public.get_chat_presence(_user_ids uuid[])
RETURNS TABLE (user_id uuid, status text, last_seen timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.user_id, p.status, p.last_seen
  FROM public.user_presence p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = ANY (_user_ids)
    AND EXISTS (
      SELECT 1
      FROM public.conversation_participants mine
      JOIN public.conversation_participants theirs ON theirs.conversation_id = mine.conversation_id
      WHERE mine.user_id = auth.uid() AND theirs.user_id = p.user_id
    );
$$;

REVOKE ALL ON FUNCTION public.get_chat_presence(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chat_presence(uuid[]) TO authenticated, service_role;