CREATE TABLE public.remote_work_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
 title text NOT NULL,
 details text,
 due_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Africa/Kampala')::date),
 status text NOT NULL DEFAULT 'pending',
 completion_note text,
 completed_at timestamptz,
 assigned_by text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.remote_work_tasks TO authenticated;
GRANT ALL ON public.remote_work_tasks TO service_role;
ALTER TABLE public.remote_work_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage tasks" ON public.remote_work_tasks FOR ALL TO authenticated
 USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE POLICY "Staff read own tasks" ON public.remote_work_tasks FOR SELECT TO authenticated
 USING (employee_id IN (SELECT e.id FROM public.employees e WHERE lower(e.email)=lower(auth.jwt()->>'email')));
CREATE INDEX ON public.remote_work_tasks(employee_id, due_date);

CREATE OR REPLACE FUNCTION public.update_my_remote_task(p_task_id uuid, p_status text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n int;
BEGIN
 IF p_status NOT IN ('pending','in_progress','done') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 UPDATE remote_work_tasks t SET status=p_status, completion_note=nullif(trim(p_note),''),
   completed_at=CASE WHEN p_status='done' THEN now() ELSE NULL END, updated_at=now()
 WHERE t.id=p_task_id AND t.employee_id IN (SELECT e.id FROM employees e WHERE lower(e.email)=lower(auth.jwt()->>'email'));
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n=0 THEN RAISE EXCEPTION 'Task not found'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.update_my_remote_task(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_remote_task(uuid,text,text) TO authenticated;