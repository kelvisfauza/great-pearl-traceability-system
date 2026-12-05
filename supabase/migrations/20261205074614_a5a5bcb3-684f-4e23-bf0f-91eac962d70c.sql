CREATE TABLE public.weekly_performance_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 week_start date NOT NULL,
 recipient_key text NOT NULL,
 recipient_email text NOT NULL,
 employee_id uuid REFERENCES public.employees(id),
 snapshot jsonb NOT NULL,
 score numeric,
 status text NOT NULL DEFAULT 'sending',
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(week_start,recipient_key)
);
GRANT ALL ON public.weekly_performance_deliveries TO service_role;
ALTER TABLE public.weekly_performance_deliveries ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION remote_work_private.touch_weekly_delivery() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION remote_work_private.touch_weekly_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER touch_weekly_delivery BEFORE UPDATE ON public.weekly_performance_deliveries FOR EACH ROW EXECUTE FUNCTION remote_work_private.touch_weekly_delivery();
CREATE OR REPLACE FUNCTION public.weekly_performance_source(p_week_start date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF extract(isodow FROM p_week_start)<>1 OR p_week_start > (now() AT TIME ZONE 'Africa/Kampala')::date THEN RAISE EXCEPTION 'Select a current or past Monday'; END IF;
 RETURN jsonb_build_object(
 'week_start',p_week_start,'week_end',p_week_start+6,'generated_at',now(),
 'staff',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'email',e.email,'department',e.department,'join_date',e.join_date) ORDER BY e.name) FROM employees e WHERE lower(e.status)='active' AND e.disabled IS DISTINCT FROM true AND e.is_training_account IS DISTINCT FROM true),'[]'::jsonb),
 'days', (SELECT jsonb_agg(jsonb_build_object('date',d::date,'holiday',EXISTS(SELECT 1 FROM public_holidays h WHERE h.holiday_date=d::date),'workers',public.remote_work_daily_summary(d::date)) ORDER BY d) FROM generate_series(p_week_start::timestamp,least((p_week_start+6)::timestamp,(now() AT TIME ZONE 'Africa/Kampala')::date::timestamp),interval '1 day') d),
 'tasks',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY due_date,created_at) FROM remote_work_tasks t WHERE t.due_date BETWEEN p_week_start AND p_week_start+6),'[]'::jsonb)
 );
END $$;
REVOKE ALL ON FUNCTION public.weekly_performance_source(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.weekly_performance_source(date) TO service_role;