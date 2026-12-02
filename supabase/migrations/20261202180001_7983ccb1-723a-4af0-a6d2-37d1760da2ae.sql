CREATE SCHEMA IF NOT EXISTS remote_work_private;
ALTER FUNCTION public.update_my_remote_task(uuid,text,text) SET SCHEMA remote_work_private;
REVOKE ALL ON FUNCTION remote_work_private.update_my_remote_task(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA remote_work_private TO authenticated;
GRANT EXECUTE ON FUNCTION remote_work_private.update_my_remote_task(uuid,text,text) TO authenticated;
CREATE FUNCTION public.update_my_remote_task(p_task_id uuid, p_status text, p_note text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT remote_work_private.update_my_remote_task(p_task_id,p_status,p_note) $$;
REVOKE ALL ON FUNCTION public.update_my_remote_task(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_remote_task(uuid,text,text) TO authenticated;