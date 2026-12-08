CREATE TABLE public.loyalty_arrears_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 cutoff_date date NOT NULL, captured_before timestamptz NOT NULL,
 expected_items integer NOT NULL, expected_amount numeric NOT NULL,
 snapshot_hash text NOT NULL, snapshot jsonb NOT NULL,
 authorized_by text NOT NULL, status text NOT NULL DEFAULT 'prepared',
 credited_amount numeric NOT NULL DEFAULT 0, credited_recipients integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.loyalty_arrears_runs TO authenticated;
GRANT ALL ON public.loyalty_arrears_runs TO service_role;
ALTER TABLE public.loyalty_arrears_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY loyalty_arrears_admin_read ON public.loyalty_arrears_runs FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE TABLE public.loyalty_arrears_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES public.loyalty_arrears_runs(id),
 employee_id uuid NOT NULL, wallet_user_id text NOT NULL, employee_name text NOT NULL,
 employee_email text NOT NULL, amount numeric NOT NULL, items integer NOT NULL,
 period_from date NOT NULL, period_to date NOT NULL, accrual_ids uuid[] NOT NULL,
 ledger_id uuid NOT NULL REFERENCES public.ledger_entries(id), ledger_reference text NOT NULL UNIQUE,
 email_state text NOT NULL DEFAULT 'pending', sms_state text NOT NULL DEFAULT 'pending',
 claimed_at timestamptz, email_result jsonb, sms_result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(run_id,employee_id)
);
GRANT SELECT ON public.loyalty_arrears_receipts TO authenticated;
GRANT ALL ON public.loyalty_arrears_receipts TO service_role;
ALTER TABLE public.loyalty_arrears_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY loyalty_arrears_receipts_admin_read ON public.loyalty_arrears_receipts FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE TRIGGER loyalty_arrears_runs_updated BEFORE UPDATE ON public.loyalty_arrears_runs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER loyalty_arrears_receipts_updated BEFORE UPDATE ON public.loyalty_arrears_receipts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.apply_loyalty_arrears(p_run_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE run public.loyalty_arrears_runs%ROWTYPE; a public.loyalty_daily_accruals%ROWTYPE; emp public.employees%ROWTYPE;
 s jsonb; uid text; mapped jsonb := '[]'; r record; ids uuid[]; ref text; lid uuid; inserted_count integer;
 v_count integer:=0; v_amount numeric:=0; v_recipients integer:=0; source_ref text; daily_at timestamptz;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('loyalty_credit_serialization'));
 SELECT * INTO run FROM public.loyalty_arrears_runs WHERE id=p_run_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown reconciliation'; END IF;
 IF run.status='credited' THEN RETURN jsonb_build_object('ok',true,'replayed',true,'amount',run.credited_amount,'recipients',run.credited_recipients); END IF;
 IF run.status<>'prepared' THEN RAISE EXCEPTION 'Reconciliation is not prepared'; END IF;
 IF public.loyalty_awards_suspended() OR public.loyalty_award_mode()='off' THEN RAISE EXCEPTION 'Loyalty is suspended; no arrears were credited'; END IF;
 IF jsonb_array_length(run.snapshot)<>run.expected_items OR run.expected_amount<=0 THEN RAISE EXCEPTION 'Invalid reconciliation snapshot'; END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(run.snapshot) ORDER BY value->>'id' LOOP
   SELECT * INTO a FROM public.loyalty_daily_accruals WHERE id=(s->>'id')::uuid FOR UPDATE;
   IF NOT FOUND OR a.credited OR a.ledger_reference IS NOT NULL OR a.amount<=0 OR a.amount IS NULL OR a.user_id<>s->>'user_id' OR a.amount<>(s->>'amount')::numeric OR a.accrual_date<>(s->>'accrual_date')::date OR a.metadata IS DISTINCT FROM s->'metadata' OR a.created_at<>(s->>'created_at')::timestamptz THEN RAISE EXCEPTION 'Accrual changed or already linked: %',s->>'id'; END IF;
   IF a.accrual_date>run.cutoff_date OR a.created_at>=run.captured_before THEN RAISE EXCEPTION 'Accrual is outside approved period'; END IF;
   SELECT e.* INTO emp FROM public.employees e LEFT JOIN auth.users u ON u.id::text=a.user_id
     WHERE e.id::text=a.user_id OR e.auth_user_id::text=a.user_id OR lower(e.email)=lower(u.email);
   IF NOT FOUND THEN RAISE EXCEPTION 'Employee identity unresolved: %',a.id; END IF;
   IF (SELECT count(*) FROM public.employees e LEFT JOIN auth.users u ON u.id::text=a.user_id WHERE e.id::text=a.user_id OR e.auth_user_id::text=a.user_id OR lower(e.email)=lower(u.email))<>1 THEN RAISE EXCEPTION 'Ambiguous employee identity: %',a.id; END IF;
   IF emp.disabled IS TRUE OR lower(coalesce(emp.status,''))<>'active' OR coalesce(emp.email,'')='' THEN RAISE EXCEPTION 'Inactive or unavailable employee: %',emp.id; END IF;
   uid:=public.get_unified_user_id(emp.email);
   IF uid IS NULL OR uid='' THEN RAISE EXCEPTION 'Wallet identity unresolved: %',emp.id; END IF;
   source_ref:=a.metadata->>'reference';
   IF source_ref IS NOT NULL AND EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.reference=source_ref) THEN RAISE EXCEPTION 'Original reward already exists: %',a.id; END IF;
   IF EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.metadata->'accrual_ids' @> jsonb_build_array(a.id::text)) THEN RAISE EXCEPTION 'Accrual already included in a credit: %',a.id; END IF;
   SELECT min(le.created_at) INTO daily_at FROM public.ledger_entries le WHERE le.reference='LOYALTY-DAILY-'||a.accrual_date::text||'-'||left(a.user_id,8);
   IF daily_at IS NOT NULL AND daily_at>=a.created_at THEN RAISE EXCEPTION 'Ambiguous earlier daily-credit inclusion: %',a.id; END IF;
   mapped:=mapped||jsonb_build_array(jsonb_build_object('id',a.id,'employee_id',emp.id,'wallet_user_id',uid,'employee_name',emp.name,'employee_email',emp.email,'amount',a.amount,'accrual_date',a.accrual_date));
   v_count:=v_count+1; v_amount:=v_amount+a.amount;
 END LOOP;
 IF v_count<>run.expected_items OR v_amount<>run.expected_amount THEN RAISE EXCEPTION 'Reconciliation totals changed'; END IF;
 IF md5((SELECT string_agg(value->>'id'||':'||value->>'amount',',' ORDER BY value->>'id') FROM jsonb_array_elements(run.snapshot)))<>run.snapshot_hash THEN RAISE EXCEPTION 'Snapshot fingerprint changed'; END IF;
 PERFORM 1 FROM public.treasury_accounts WHERE code='loyalty_fund' AND balance>=v_amount FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TREASURY_INSUFFICIENT: Loyalty Rewards Fund cannot cover UGX %',v_amount USING HINT='loyalty_fund'; END IF;
 FOR r IN SELECT value->>'employee_id' AS eid,value->>'wallet_user_id' AS uid,min(value->>'employee_name') AS ename,min(value->>'employee_email') AS email,sum((value->>'amount')::numeric) AS amount,count(*)::int AS items,min((value->>'accrual_date')::date) AS period_from,max((value->>'accrual_date')::date) AS period_to,array_agg((value->>'id')::uuid ORDER BY value->>'id') AS ids FROM jsonb_array_elements(mapped) GROUP BY 1,2 ORDER BY 1 LOOP
   ref:='LOYALTY-ARREARS-'||run.id::text||'-'||r.eid;
   lid:=NULL;
   INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
   VALUES(r.uid,'LOYALTY_REWARD',r.amount,ref,'SYSTEM_AWARD',jsonb_build_object('daily_batch',true,'type','loyalty_arrears','run_id',run.id,'accrual_ids',to_jsonb(r.ids),'period_from',r.period_from,'period_to',r.period_to,'activity_count',r.items,'initiated_by',run.authorized_by,'description','Loyalty arrears for '||r.period_from::text||' to '||r.period_to::text)) RETURNING id INTO lid;
   IF lid IS NULL OR NOT EXISTS(SELECT 1 FROM public.ledger_entries WHERE id=lid AND user_id=r.uid AND amount=r.amount AND reference=ref) THEN RAISE EXCEPTION 'Wallet credit was not saved'; END IF;
   IF (SELECT coalesce(sum(amount),0) FROM public.treasury_account_entries WHERE ledger_entry_id=lid AND account_code='loyalty_fund' AND direction='debit')<>r.amount THEN RAISE EXCEPTION 'Loyalty Treasury draw does not match wallet credit'; END IF;
   UPDATE public.loyalty_daily_accruals SET credited=true,credited_at=now(),ledger_reference=ref WHERE id=ANY(r.ids) AND credited=false;
   GET DIAGNOSTICS inserted_count=ROW_COUNT;
   IF inserted_count<>r.items THEN RAISE EXCEPTION 'Accrual linkage changed'; END IF;
   INSERT INTO public.loyalty_arrears_receipts(run_id,employee_id,wallet_user_id,employee_name,employee_email,amount,items,period_from,period_to,accrual_ids,ledger_id,ledger_reference) VALUES(run.id,r.eid::uuid,r.uid,r.ename,r.email,r.amount,r.items,r.period_from,r.period_to,r.ids,lid,ref);
   v_recipients:=v_recipients+1;
 END LOOP;
 UPDATE public.loyalty_arrears_runs SET status='credited',credited_amount=v_amount,credited_recipients=v_recipients WHERE id=run.id;
 INSERT INTO public.audit_logs(action,table_name,record_id,record_data,reason,performed_by) VALUES('loyalty_arrears_credited','loyalty_arrears_runs',run.id::text,jsonb_build_object('amount',v_amount,'items',v_count,'recipients',v_recipients,'snapshot_hash',run.snapshot_hash,'cutoff_date',run.cutoff_date),'Owner-authorized held loyalty reconciliation; managed database execution, not a staff sign-in',run.authorized_by);
 RETURN jsonb_build_object('ok',true,'replayed',false,'amount',v_amount,'items',v_count,'recipients',v_recipients);
END $$;
REVOKE ALL ON FUNCTION public.apply_loyalty_arrears(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_loyalty_arrears(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_loyalty_arrears_notice(p_run_id uuid) RETURNS SETOF public.loyalty_arrears_receipts
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid;
BEGIN
 SELECT r.id INTO rid FROM public.loyalty_arrears_receipts r JOIN public.loyalty_arrears_runs run ON run.id=r.run_id
 JOIN public.ledger_entries le ON le.id=r.ledger_id AND le.user_id=r.wallet_user_id AND le.amount=r.amount AND le.reference=r.ledger_reference AND le.entry_type='LOYALTY_REWARD'
 WHERE r.run_id=p_run_id AND run.status='credited' AND r.email_state='pending' AND r.sms_state='pending'
 AND (SELECT count(*) FROM public.loyalty_daily_accruals a WHERE a.id=ANY(r.accrual_ids) AND a.credited AND a.ledger_reference=r.ledger_reference)=r.items
 ORDER BY r.created_at,r.id FOR UPDATE OF r SKIP LOCKED LIMIT 1;
 IF rid IS NULL THEN RETURN; END IF;
 RETURN QUERY UPDATE public.loyalty_arrears_receipts SET email_state='processing',sms_state='processing',claimed_at=now() WHERE id=rid RETURNING *;
END $$;
REVOKE ALL ON FUNCTION public.claim_loyalty_arrears_notice(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_loyalty_arrears_notice(uuid) TO service_role;

-- Freeze only the reviewed backlog, not new earnings recorded today.
DO $$ DECLARE n integer; amt numeric; fingerprint text; snap jsonb; BEGIN
 SELECT count(*),sum(amount),md5(string_agg(id::text||':'||amount::text,',' ORDER BY id)),jsonb_agg(jsonb_build_object('id',id,'user_id',user_id,'amount',amount,'accrual_date',accrual_date,'metadata',metadata,'created_at',created_at) ORDER BY id)
 INTO n,amt,fingerprint,snap FROM public.loyalty_daily_accruals WHERE credited=false AND accrual_date<='2026-12-07' AND created_at<'2026-12-08T09:18:00Z';
 IF n<>537 OR amt<>86975 OR fingerprint<>'5848178fe9c5a0e545ab80b58d6fc731' THEN RAISE EXCEPTION 'Reviewed backlog changed; do not credit'; END IF;
 INSERT INTO public.loyalty_arrears_runs(id,cutoff_date,captured_before,expected_items,expected_amount,snapshot_hash,snapshot,authorized_by) VALUES('b2cbe2ed-28ed-4d76-a43f-6c3e1a027c81','2026-12-07','2026-12-08T09:18:00Z',n,amt,fingerprint,snap,'Fauza Kelvis — owner request 8 December 2026');
END $$;