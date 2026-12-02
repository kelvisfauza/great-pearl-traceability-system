CREATE SCHEMA IF NOT EXISTS remote_work_private;
REVOKE ALL ON SCHEMA remote_work_private FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION remote_work_private.validate_daily_work_report() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE k text;
BEGIN
 IF NEW.report_date >= DATE '2026-12-02' AND COALESCE(NEW.report_data->>'is_monthly_report','false') <> 'true' THEN
  FOREACH k IN ARRAY ARRAY['work_completed','work_outcomes','work_blockers','work_next_steps'] LOOP
   IF jsonb_typeof(NEW.report_data->k) IS DISTINCT FROM 'string' OR length(btrim(NEW.report_data->>k)) < 1 OR length(NEW.report_data->>k)>4000 THEN RAISE EXCEPTION 'Daily work report requires % (1–4000 characters)', k; END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_daily_work_report BEFORE INSERT ON public.employee_daily_reports FOR EACH ROW EXECUTE FUNCTION remote_work_private.validate_daily_work_report();
CREATE OR REPLACE FUNCTION public.remote_work_daily_summary(p_date date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH staff AS (
 SELECT e.id,e.name,e.email,e.department,public.get_unified_user_id(e.email) AS unified_id,
 EXISTS(SELECT 1 FROM approval_requests a WHERE a.type='leave' AND lower(a.status)='approved' AND lower(a.requestedby)=lower(e.email) AND a.details->>'start_date'<=p_date::text AND a.details->>'end_date'>=p_date::text) AS on_leave,
 EXISTS(SELECT 1 FROM employee_suspensions s WHERE lower(s.employee_email)=lower(e.email) AND s.lifted_at IS NULL AND lower(coalesce(s.status,'')) NOT IN ('lifted','ended','cancelled') AND s.start_date<=p_date AND (s.end_date IS NULL OR s.end_date>=p_date)) AS suspended
 FROM employees e WHERE lower(e.status)='active' AND e.disabled IS DISTINCT FROM true AND e.is_training_account IS DISTINCT FROM true
), rows AS (
 SELECT s.*, (SELECT count(*) FROM employee_login_tracker l WHERE (l.employee_id::text=s.id::text OR lower(l.employee_email)=lower(s.email)) AND l.login_time >= (p_date::timestamp AT TIME ZONE 'Africa/Kampala') AND l.login_time < ((p_date+1)::timestamp AT TIME ZONE 'Africa/Kampala')) AS sign_ins,
 (SELECT min(l.login_time) FROM employee_login_tracker l WHERE (l.employee_id::text=s.id::text OR lower(l.employee_email)=lower(s.email)) AND l.login_time >= (p_date::timestamp AT TIME ZONE 'Africa/Kampala') AND l.login_time < ((p_date+1)::timestamp AT TIME ZONE 'Africa/Kampala')) AS first_sign_in,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('type',x.activity_type,'count',x.n) ORDER BY x.activity_type) FROM (SELECT a.activity_type,count(*) n FROM user_activity a WHERE a.user_id::text IN (s.unified_id,s.id::text) AND a.created_at >= (p_date::timestamp AT TIME ZONE 'Africa/Kampala') AND a.created_at < ((p_date+1)::timestamp AT TIME ZONE 'Africa/Kampala') GROUP BY a.activity_type) x),'[]'::jsonb) AS actions,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('submitted_at',r.submitted_at,'data',r.report_data) ORDER BY r.submitted_at) FROM employee_daily_reports r WHERE r.employee_id::text=s.id::text AND r.report_date=p_date AND lower(r.status)='submitted' AND coalesce(r.report_data->>'is_monthly_report','false')<>'true'),'[]'::jsonb) AS reports
 FROM staff s
)
SELECT coalesce(jsonb_agg(to_jsonb(rows)-'unified_id' ORDER BY name),'[]'::jsonb) FROM rows;
$$;
REVOKE ALL ON FUNCTION public.remote_work_daily_summary(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.remote_work_daily_summary(date) TO service_role;
REVOKE ALL ON FUNCTION remote_work_private.validate_daily_work_report() FROM PUBLIC,anon,authenticated;