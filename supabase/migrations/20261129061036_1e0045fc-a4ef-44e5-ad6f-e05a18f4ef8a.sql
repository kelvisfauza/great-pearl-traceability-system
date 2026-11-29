CREATE OR REPLACE FUNCTION public.can_track_patricia_salary()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.status = 'Active' AND NOT COALESCE(e.disabled,false))
 AND (public.is_current_user_administrator() OR public.user_has_permission('Human Resources') OR public.user_has_permission('Human Resources:manage') OR public.user_has_permission('Human Resources:edit') OR public.can_process_finance());
$$;
REVOKE ALL ON FUNCTION public.can_track_patricia_salary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_track_patricia_salary() TO authenticated, service_role;

CREATE TABLE public.patricia_salary_instalments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL DEFAULT '0e2c7439-c3f4-4873-95e3-c45229c206bb' REFERENCES public.employees(id),
 salary_month date NOT NULL,
 paid_on date NOT NULL,
 amount integer NOT NULL DEFAULT 50000,
 instalment_number integer NOT NULL,
 payment_reference text NOT NULL,
 notes text NOT NULL DEFAULT '',
 submission_id uuid NOT NULL UNIQUE,
 recorded_by uuid NOT NULL,
 recorded_by_name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (salary_month, instalment_number)
);
GRANT SELECT ON public.patricia_salary_instalments TO authenticated;
GRANT ALL ON public.patricia_salary_instalments TO service_role;
ALTER TABLE public.patricia_salary_instalments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorised salary staff read Patricia tracker" ON public.patricia_salary_instalments FOR SELECT TO authenticated USING (public.can_track_patricia_salary());
CREATE UNIQUE INDEX patricia_salary_reference_unique ON public.patricia_salary_instalments (salary_month, lower(btrim(payment_reference)));

CREATE OR REPLACE FUNCTION public.guard_patricia_salary_instalment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer; v_name text;
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Salary tracker records are immutable'; END IF;
 IF NOT public.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF NEW.employee_id <> '0e2c7439-c3f4-4873-95e3-c45229c206bb'::uuid THEN RAISE EXCEPTION 'This tracker is only for Patricia'; END IF;
 IF NEW.amount <> 50000 THEN RAISE EXCEPTION 'Each instalment must be UGX 50,000'; END IF;
 IF NEW.salary_month <> date_trunc('month',NEW.paid_on)::date OR NEW.paid_on > (now() AT TIME ZONE 'Africa/Kampala')::date THEN RAISE EXCEPTION 'Choose an actual paid date in the salary month'; END IF;
 IF length(btrim(NEW.payment_reference)) < 3 OR length(btrim(NEW.payment_reference)) > 120 OR length(NEW.notes)>1000 THEN RAISE EXCEPTION 'Provide a payment reference of 3–120 characters and notes up to 1,000 characters'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('patricia_salary:' || NEW.salary_month::text,0));
 SELECT count(*) INTO v_count FROM public.patricia_salary_instalments WHERE salary_month=NEW.salary_month;
 IF v_count >= 4 THEN RAISE EXCEPTION 'UGX 200,000 monthly salary cap reached'; END IF;
 SELECT e.name INTO v_name FROM public.employees e WHERE e.auth_user_id=auth.uid();
 NEW.instalment_number := v_count+1;
 NEW.recorded_by := auth.uid(); NEW.recorded_by_name := v_name;
 NEW.payment_reference := btrim(NEW.payment_reference);
 NEW.created_at := now();
 RETURN NEW;
END;
$$;
CREATE TRIGGER guard_patricia_salary_instalment BEFORE INSERT OR UPDATE OR DELETE ON public.patricia_salary_instalments FOR EACH ROW EXECUTE FUNCTION public.guard_patricia_salary_instalment();
REVOKE ALL ON FUNCTION public.guard_patricia_salary_instalment() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_patricia_salary_instalment(p_paid_on date, p_reference text, p_notes text, p_submission_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.patricia_salary_instalments; v_month date;
BEGIN
 IF NOT public.can_track_patricia_salary() THEN RAISE EXCEPTION 'Salary tracker access denied' USING ERRCODE='42501'; END IF;
 IF p_paid_on IS NULL OR p_submission_id IS NULL THEN RAISE EXCEPTION 'Paid date and submission reference are required'; END IF;
 v_month := date_trunc('month',p_paid_on)::date;
 PERFORM pg_advisory_xact_lock(hashtextextended('patricia_salary:' || v_month::text,0));
 SELECT * INTO v_row FROM public.patricia_salary_instalments WHERE submission_id=p_submission_id;
 IF FOUND THEN
  IF v_row.paid_on IS DISTINCT FROM p_paid_on OR v_row.payment_reference IS DISTINCT FROM btrim(p_reference) OR v_row.notes IS DISTINCT FROM COALESCE(p_notes,'') OR v_row.recorded_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Submission reference already used for another record'; END IF;
  RETURN to_jsonb(v_row);
 END IF;
 INSERT INTO public.patricia_salary_instalments(salary_month,paid_on,instalment_number,payment_reference,notes,submission_id,recorded_by,recorded_by_name)
 VALUES (v_month,p_paid_on,1,p_reference,COALESCE(p_notes,''),p_submission_id,auth.uid(),'') RETURNING * INTO v_row;
 RETURN to_jsonb(v_row);
END;
$$;
REVOKE ALL ON FUNCTION public.record_patricia_salary_instalment(date,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_patricia_salary_instalment(date,text,text,uuid) TO authenticated;
COMMENT ON TABLE public.patricia_salary_instalments IS 'Record-only staff tracker of already-paid Patricia salary instalments. Never posts to payment, payroll, ledger or treasury systems.';