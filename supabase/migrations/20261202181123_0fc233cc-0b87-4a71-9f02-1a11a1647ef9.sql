CREATE TABLE public.staff_record_actions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 table_name text NOT NULL,
 action text NOT NULL,
 record_id text,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_record_actions TO service_role;
ALTER TABLE public.staff_record_actions ENABLE ROW LEVEL SECURITY;
CREATE INDEX staff_record_actions_user_time ON public.staff_record_actions(user_id, created_at);

CREATE OR REPLACE FUNCTION remote_work_private.log_staff_record_action() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    BEGIN
      INSERT INTO public.staff_record_actions(user_id,table_name,action,record_id)
      VALUES (auth.uid(), TG_TABLE_NAME, lower(TG_OP), to_jsonb(coalesce(NEW,OLD))->>'id');
    EXCEPTION WHEN OTHERS THEN NULL; -- never block the real save
    END;
  END IF;
  RETURN coalesce(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION remote_work_private.log_staff_record_action() FROM PUBLIC,anon,authenticated;

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['coffee_records','quality_assessments','sales_transactions','milling_transactions','milling_jobs','milling_cash_transactions','milling_expenses','finance_expenses','approval_requests','employee_daily_reports','remote_work_tasks','field_purchases','market_prices','supplier_payments','suppliers','eudr_dispatch_reports','quality_dispatch_analyses','store_clearances','pending_supplier_requests','provider_submission_requests'] LOOP
  IF to_regclass('public.'||t) IS NOT NULL THEN
   EXECUTE format('DROP TRIGGER IF EXISTS zz_staff_record_action ON public.%I', t);
   EXECUTE format('CREATE TRIGGER zz_staff_record_action AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION remote_work_private.log_staff_record_action()', t);
  END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.remote_work_daily_timeline(p_date date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH b AS (SELECT (p_date::timestamp AT TIME ZONE 'Africa/Kampala') s, ((p_date+1)::timestamp AT TIME ZONE 'Africa/Kampala') e),
staff AS (SELECT e.id,e.email,public.get_unified_user_id(e.email) uid FROM employees e WHERE lower(e.status)='active' AND e.disabled IS DISTINCT FROM true AND e.is_training_account IS DISTINCT FROM true),
ev AS (
 SELECT st.id::text emp, l.login_time at, 'sign_in' kind, NULL::text page, NULL::text detail FROM staff st, b, employee_login_tracker l
  WHERE (l.employee_id::text=st.id::text OR lower(l.employee_email)=lower(st.email)) AND l.login_time>=b.s AND l.login_time<b.e
 UNION ALL
 SELECT st.id::text, a.created_at, a.activity_type, a.metadata->>'page', NULL FROM staff st, b, user_activity a
  WHERE a.user_id::text IN (st.uid, st.id::text) AND a.created_at>=b.s AND a.created_at<b.e
 UNION ALL
 SELECT st.id::text, r.created_at, 'saved', r.table_name, r.action FROM staff st, b, staff_record_actions r
  WHERE r.user_id::text IN (st.uid, st.id::text) AND r.created_at>=b.s AND r.created_at<b.e
)
SELECT coalesce(jsonb_object_agg(emp, evs),'{}'::jsonb) FROM (
 SELECT emp, jsonb_agg(jsonb_build_object('at',at,'kind',kind,'page',page,'detail',detail) ORDER BY at) evs FROM ev GROUP BY emp) x;
$$;
REVOKE ALL ON FUNCTION public.remote_work_daily_timeline(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.remote_work_daily_timeline(date) TO service_role;