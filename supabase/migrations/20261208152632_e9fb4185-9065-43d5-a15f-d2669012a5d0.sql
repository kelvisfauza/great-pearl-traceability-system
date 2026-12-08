CREATE TABLE public.christmas_gift_awards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid NOT NULL REFERENCES public.employees(id), year integer NOT NULL DEFAULT 2026,
 performance_score numeric NOT NULL, amount integer NOT NULL, review_evidence text NOT NULL, status text NOT NULL DEFAULT 'pending_finance',
 reviewed_by uuid NOT NULL, reviewed_email text NOT NULL, finance_by uuid, finance_at timestamptz, claimed_at timestamptz, ledger_id uuid, reference text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(employee_id,year)
);
GRANT SELECT ON public.christmas_gift_awards TO authenticated;
GRANT ALL ON public.christmas_gift_awards TO service_role;
ALTER TABLE public.christmas_gift_awards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own Christmas gift or authorized reviewer" ON public.christmas_gift_awards FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.employees e WHERE e.auth_user_id=auth.uid() AND lower(e.status)='active' AND e.disabled IS NOT TRUE AND (e.id=christmas_gift_awards.employee_id OR public.is_current_user_admin() OR public.can_process_finance()))
);
CREATE FUNCTION public.christmas_gift_date_open(p_now timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT p_now >= '2026-12-18T00:00:00+03:00'::timestamptz $$;
REVOKE ALL ON FUNCTION public.christmas_gift_date_open(timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.christmas_gift_date_open(timestamptz) TO authenticated,service_role;
CREATE FUNCTION public.validate_christmas_gift_award() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.year<>2026 OR NEW.performance_score IS NULL OR NEW.performance_score::text IN ('NaN','Infinity','-Infinity') OR NEW.performance_score<0 OR NEW.performance_score>100 OR NEW.amount<>floor(NEW.performance_score*2000) OR NEW.amount<0 OR NEW.amount>200000 THEN RAISE EXCEPTION 'Invalid Christmas gift year, score or amount'; END IF;
 IF length(btrim(NEW.review_evidence))<10 OR length(NEW.review_evidence)>5000 THEN RAISE EXCEPTION 'Full-year assessment evidence required'; END IF;
 IF NEW.status NOT IN ('pending_finance','ready','paid','rejected') THEN RAISE EXCEPTION 'Invalid gift status'; END IF;
 IF TG_OP='UPDATE' AND (NEW.employee_id,NEW.year,NEW.performance_score,NEW.amount,NEW.review_evidence,NEW.reviewed_by,NEW.reviewed_email) IS DISTINCT FROM (OLD.employee_id,OLD.year,OLD.performance_score,OLD.amount,OLD.review_evidence,OLD.reviewed_by,OLD.reviewed_email) THEN RAISE EXCEPTION 'Submitted gift assessments are immutable'; END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER validate_christmas_gift_award BEFORE INSERT OR UPDATE ON public.christmas_gift_awards FOR EACH ROW EXECUTE FUNCTION public.validate_christmas_gift_award();
CREATE FUNCTION public.christmas_gift_action(p_action text,p_employee_id uuid DEFAULT NULL,p_score numeric DEFAULT NULL,p_evidence text DEFAULT NULL,p_award_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor public.employees%rowtype; target public.employees%rowtype; a public.christmas_gift_awards%rowtype; v_uid text; v_id uuid; v_reference text; v_bal numeric; v_ledger uuid;
BEGIN
 SELECT * INTO actor FROM public.employees WHERE auth_user_id=auth.uid() AND lower(status)='active' AND disabled IS NOT TRUE;
 IF actor.id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Active staff sign-in required'); END IF;
 IF p_action='review' THEN
  IF NOT public.is_current_user_admin() THEN RETURN jsonb_build_object('ok',false,'error','Only an Administrator can review gifts'); END IF;
  IF p_employee_id=actor.id THEN RETURN jsonb_build_object('ok',false,'error','Another Admin must assess your gift'); END IF;
  SELECT * INTO target FROM public.employees WHERE id=p_employee_id AND lower(status)='active' AND disabled IS NOT TRUE;
  IF target.id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Active employee required'); END IF;
  INSERT INTO public.christmas_gift_awards(employee_id,performance_score,amount,review_evidence,reviewed_by,reviewed_email)
   VALUES(target.id,p_score,floor(p_score*2000),p_evidence,auth.uid(),actor.email) RETURNING * INTO a;
 ELSIF p_action IN ('approve','reject','claim') THEN
  SELECT * INTO a FROM public.christmas_gift_awards WHERE id=p_award_id FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Gift not found'); END IF;
  IF p_action IN ('approve','reject') THEN
   IF NOT public.can_process_finance() OR a.reviewed_by=auth.uid() OR a.employee_id=actor.id THEN RETURN jsonb_build_object('ok',false,'error','A separate authorized Finance processor must decide this gift'); END IF;
   IF a.status<>'pending_finance' THEN RETURN jsonb_build_object('ok',false,'error','Gift already decided; refresh the list'); END IF;
   UPDATE public.christmas_gift_awards SET status=CASE WHEN p_action='approve' THEN 'ready' ELSE 'rejected' END,finance_by=auth.uid(),finance_at=now() WHERE id=a.id RETURNING * INTO a;
  ELSE
   IF a.employee_id<>actor.id THEN RETURN jsonb_build_object('ok',false,'error','This gift does not belong to you'); END IF;
   IF a.status='paid' THEN RETURN jsonb_build_object('ok',true,'already_paid',true,'reference',a.reference,'amount',a.amount); END IF;
   IF a.status<>'ready' OR a.finance_by IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Gift requires Finance approval'); END IF;
   IF NOT public.christmas_gift_date_open(now()) THEN RETURN jsonb_build_object('ok',false,'error','Gifts open on 18 December 2026'); END IF;
   v_uid:=public.get_unified_user_id(actor.email);
   IF v_uid IS NULL OR v_uid<>auth.uid()::text THEN RETURN jsonb_build_object('ok',false,'error','Wallet identity must be verified'); END IF;
   v_reference:='XMAS-2026-'||a.id::text;
   IF a.amount>0 THEN
    SELECT balance INTO v_bal FROM public.treasury_accounts WHERE code='general' AND is_active FOR UPDATE;
    IF v_bal IS NULL OR v_bal<a.amount THEN RETURN jsonb_build_object('ok',false,'error','TREASURY_INSUFFICIENT: fund General Account before opening this gift'); END IF;
    INSERT INTO public.ledger_entries(user_id,entry_type,amount,source_category,reference,metadata) VALUES(v_uid,'BONUS',a.amount,'BONUS',v_reference,jsonb_build_object('type','christmas_wallet_gift','description','Christmas 2026 performance gift','gift_award_id',a.id,'performance_score',a.performance_score,'assessment_year',2026,'treasury_account','general','initiated_by',actor.email)) RETURNING id INTO v_ledger;
    IF v_ledger IS NULL THEN RAISE EXCEPTION 'Gift wallet credit was not saved'; END IF;
   END IF;
   UPDATE public.christmas_gift_awards SET status='paid',claimed_at=now(),ledger_id=v_ledger,reference=v_reference WHERE id=a.id RETURNING * INTO a;
  END IF;
 ELSE RETURN jsonb_build_object('ok',false,'error','Unknown gift action'); END IF;
 INSERT INTO public.audit_logs(action,table_name,record_id,record_data,performed_by,department) VALUES('christmas_gift_'||p_action,'christmas_gift_awards',a.id::text,to_jsonb(a),actor.email,actor.department);
 RETURN jsonb_build_object('ok',true,'award',to_jsonb(a),'amount',a.amount,'reference',a.reference);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('ok',false,'error','This employee already has a Christmas 2026 assessment');
 WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'error',SQLERRM);
END $$;
REVOKE ALL ON FUNCTION public.christmas_gift_action(text,uuid,numeric,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.christmas_gift_action(text,uuid,numeric,text,uuid) TO authenticated,service_role;
-- Internal wallet gifts must not also reduce the legacy external Yo/cash pool.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.trg_ledger_to_treasury()'::regprocedure);
 IF position('BEGIN' in definition)=0 THEN RAISE EXCEPTION 'Treasury trigger body unavailable'; END IF;
 definition:=replace(definition,E'BEGIN\n',E'BEGIN\n  IF NEW.metadata->>''type'' = ''christmas_wallet_gift'' THEN RETURN NEW; END IF;\n');
 EXECUTE definition;
END $$;