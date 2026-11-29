CREATE TABLE public.patricia_salary_waivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL DEFAULT '0e2c7439-c3f4-4873-95e3-c45229c206bb',
 salary_month date NOT NULL UNIQUE,
 amount numeric NOT NULL,
 reason text NOT NULL,
 approved_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.patricia_salary_waivers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.patricia_salary_waivers TO authenticated;
GRANT ALL ON public.patricia_salary_waivers TO service_role;
ALTER TABLE public.patricia_salary_waivers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Salary tracking staff read approved waivers" ON public.patricia_salary_waivers FOR SELECT TO authenticated USING (public.can_track_patricia_salary());
CREATE FUNCTION public.guard_patricia_salary_waiver() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Salary waivers are immutable'; END IF;
 IF NEW.employee_id <> '0e2c7439-c3f4-4873-95e3-c45229c206bb'::uuid OR NEW.amount <= 0 OR NEW.amount > 200000 OR NEW.salary_month <> date_trunc('month', NEW.salary_month)::date OR length(btrim(NEW.reason)) < 3 OR length(btrim(NEW.approved_by)) < 3 THEN RAISE EXCEPTION 'Invalid salary waiver'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_patricia_salary_waiver() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_patricia_salary_waiver BEFORE INSERT OR UPDATE OR DELETE ON public.patricia_salary_waivers FOR EACH ROW EXECUTE FUNCTION public.guard_patricia_salary_waiver();
INSERT INTO public.patricia_salary_waivers(salary_month,amount,reason,approved_by) VALUES ('2026-11-01',50000,'Fauza Kelvis confirmed waiving the remaining UGX 50,000 of November salary. November closes only once the pending UGX 50,000 cooking salary is paid; charges remain separate.','Fauzakusa@greatpearlcoffee.com');
INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by,department)
SELECT 'patricia_salary_waiver_recorded','patricia_salary_waivers',id::text,to_jsonb(w),reason,approved_by,'HR' FROM public.patricia_salary_waivers w WHERE salary_month='2026-11-01';
CREATE OR REPLACE FUNCTION public.guard_patricia_salary_instalment()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_count integer; v_name text; v_vendor_paid numeric; v_sources jsonb; v_waived numeric;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Salary tracker records are immutable'; END IF;
 IF NOT public.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF NEW.employee_id<>'0e2c7439-c3f4-4873-95e3-c45229c206bb'::uuid THEN RAISE EXCEPTION 'This tracker is only for Patricia'; END IF;
 IF NEW.amount<>50000 THEN RAISE EXCEPTION 'Each instalment must be UGX 50,000'; END IF;
 IF NEW.salary_month<>date_trunc('month',NEW.paid_on)::date OR NEW.paid_on>(now() AT TIME ZONE 'Africa/Kampala')::date THEN RAISE EXCEPTION 'Choose an actual paid date in the salary month'; END IF;
 IF length(btrim(NEW.payment_reference))<3 OR length(btrim(NEW.payment_reference))>120 OR length(NEW.notes)>1000 THEN RAISE EXCEPTION 'Provide a payment reference of 3–120 characters and notes up to 1,000 characters'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('patricia_salary:'||NEW.salary_month::text,0));
 v_sources:=salary_tracker_private.cooking_requests(NEW.salary_month);
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_sources) source CROSS JOIN LATERAL jsonb_array_elements_text(source->'payment_references') ref WHERE lower(btrim(ref.value))=lower(btrim(NEW.payment_reference))) THEN RAISE EXCEPTION 'This payment is already linked from the vendor account'; END IF;
 SELECT coalesce(sum((source->>'paid_salary_amount')::numeric),0) INTO v_vendor_paid FROM jsonb_array_elements(v_sources) source;
 SELECT coalesce(sum(amount),0) INTO v_waived FROM public.patricia_salary_waivers WHERE salary_month=NEW.salary_month;
 SELECT count(*) INTO v_count FROM public.patricia_salary_instalments WHERE salary_month=NEW.salary_month;
 IF v_count*50000+v_vendor_paid+NEW.amount+v_waived>200000 THEN
  IF v_waived>0 THEN RAISE EXCEPTION 'Monthly salary remaining after the approved waiver has been reached'; END IF;
  RAISE EXCEPTION 'UGX 200,000 monthly salary cap reached';
 END IF;
 SELECT e.name INTO v_name FROM public.employees e WHERE e.auth_user_id=auth.uid();
 NEW.instalment_number:=v_count+1; NEW.recorded_by:=auth.uid(); NEW.recorded_by_name:=v_name; NEW.payment_reference:=btrim(NEW.payment_reference); NEW.created_at:=now();
 RETURN NEW;
END; $function$;