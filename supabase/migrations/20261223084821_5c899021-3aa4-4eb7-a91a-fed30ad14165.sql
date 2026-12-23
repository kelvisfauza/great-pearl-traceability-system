CREATE OR REPLACE FUNCTION payroll_release_private.decline_one(p_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p employee_salary_payments; e employees; why text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_process_finance() THEN RAISE EXCEPTION 'Finance approval required'; END IF;
 SELECT * INTO e FROM employees WHERE lower(email)=lower(current_user_email()) AND disabled IS NOT TRUE LIMIT 1;
 IF e.id IS NULL THEN RAISE EXCEPTION 'Active Finance account required'; END IF;
 why:=btrim(COALESCE(p_reason,''));
 IF length(why)<3 THEN RAISE EXCEPTION 'Give a reason for declining this salary'; END IF;
 SELECT * INTO p FROM employee_salary_payments WHERE id=p_id FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Salary not found'; END IF;
 IF p.status='cancelled' THEN RETURN jsonb_build_object('ok',true,'already_declined',true,'payment_id',p.id); END IF;
 IF p.status NOT IN ('pending_finance','processing') THEN RAISE EXCEPTION 'Salary is not awaiting Finance'; END IF;
 IF p.finance_ledger_id IS NOT NULL OR EXISTS(SELECT 1 FROM ledger_entries l WHERE l.reference='SAL-'||p.id::text) THEN RAISE EXCEPTION 'This salary was already paid into the wallet and cannot be declined'; END IF;
 -- Nothing was drawn from treasury for a waiting salary, so declining moves no money.
 UPDATE employee_salary_payments
    SET status='cancelled',
        notes=concat_ws(E'\n',NULLIF(notes,''),'Declined by '||e.name||' on '||to_char(now() AT TIME ZONE 'Africa/Kampala','DD Mon YYYY HH24:MI')||': '||left(why,300))
  WHERE id=p.id;
 IF p.payroll_run_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM employee_salary_payments WHERE payroll_run_id=p.payroll_run_id AND status IN ('pending_finance','processing'))
    AND EXISTS(SELECT 1 FROM employee_salary_payments WHERE payroll_run_id=p.payroll_run_id AND status='completed') THEN
   UPDATE payroll_runs SET status='disbursed',disbursed_at=COALESCE(disbursed_at,now()) WHERE id=p.payroll_run_id AND status='approved';
 END IF;
 RETURN jsonb_build_object('ok',true,'payment_id',p.id,'amount',p.net_salary);
END; $function$;

REVOKE ALL ON FUNCTION payroll_release_private.decline_one(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payroll_release_private.decline_one(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.finance_decline_salary(p_payment_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ SELECT payroll_release_private.decline_one(p_payment_id, p_reason); $function$;

REVOKE ALL ON FUNCTION public.finance_decline_salary(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_decline_salary(uuid,text) TO authenticated;