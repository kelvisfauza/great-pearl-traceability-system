DO $test$
DECLARE a public.employees%rowtype; f public.employees%rowtype; w public.employees%rowtype; r jsonb; gift_id uuid; before_balance numeric; denied boolean:=false;
BEGIN
 BEGIN
  SELECT * INTO a FROM public.employees WHERE auth_user_id IS NOT NULL AND role IN ('Admin','Administrator','Super Admin') AND lower(status)='active' AND disabled IS NOT TRUE ORDER BY email LIMIT 1;
  SELECT * INTO f FROM public.employees e WHERE auth_user_id IS NOT NULL AND e.id<>a.id AND role IN ('Admin','Administrator','Super Admin') AND lower(status)='active' AND disabled IS NOT TRUE ORDER BY email LIMIT 1;
  SELECT * INTO w FROM public.employees e WHERE auth_user_id IS NOT NULL AND e.id NOT IN (a.id,f.id) AND lower(status)='active' AND disabled IS NOT TRUE AND public.get_unified_user_id(email)=auth_user_id::text ORDER BY email LIMIT 1;
  IF a.id IS NULL OR f.id IS NULL OR w.id IS NULL THEN RAISE EXCEPTION 'Fixtures missing'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a.auth_user_id::text,true);
  r:=public.christmas_gift_action('review',w.id,101,'Invalid score rollback test'); IF r->>'ok'<>'false' THEN RAISE EXCEPTION 'Cap bypassed'; END IF;
  r:=public.christmas_gift_action('review',w.id,100,'Full-year management assessment rollback test'); gift_id:=(r#>>'{award,id}')::uuid; IF r->>'ok'<>'true' OR (r->>'amount')::int<>200000 THEN RAISE EXCEPTION 'Wrong cap award: %',r; END IF;
  IF public.christmas_gift_action('approve',NULL,NULL,NULL,gift_id)->>'ok'<>'false' THEN RAISE EXCEPTION 'Self approval allowed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',f.auth_user_id::text,true);
  IF public.christmas_gift_action('approve',NULL,NULL,NULL,gift_id)->>'ok'<>'true' THEN RAISE EXCEPTION 'Finance failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',w.auth_user_id::text,true);
  BEGIN INSERT INTO public.ledger_entries(user_id,entry_type,amount,source_category,reference,metadata) VALUES(w.auth_user_id::text,'BONUS',1,'ALLOWANCE','XMAS-DIRECT-ROLLBACK',jsonb_build_object('type','christmas_wallet_gift')); EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Christmas gifts require the guarded award claim' THEN RAISE; END IF; denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Direct credit bypassed boundary'; END IF;
  CREATE OR REPLACE FUNCTION public.christmas_gift_date_open(p_now timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT true $$;
  UPDATE public.treasury_accounts SET balance=balance+200000 WHERE code='general'; SELECT balance INTO before_balance FROM public.treasury_accounts WHERE code='general';
  r:=public.christmas_gift_action('claim',NULL,NULL,NULL,gift_id); IF r->>'ok'<>'true' THEN RAISE EXCEPTION 'Claim failed: %',r; END IF;
  IF public.christmas_gift_action('claim',NULL,NULL,NULL,gift_id)->>'already_paid'<>'true' THEN RAISE EXCEPTION 'Repeated claim not recognized'; END IF;
  IF before_balance-(SELECT balance FROM public.treasury_accounts WHERE code='general')<>200000 THEN RAISE EXCEPTION 'General funded incorrectly'; END IF;
  IF (SELECT count(*) FROM public.ledger_entries WHERE reference=r->>'reference' AND amount=200000)<>1 THEN RAISE EXCEPTION 'Wrong credit count'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback gift boundary tests';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END $test$;