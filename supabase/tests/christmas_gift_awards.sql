-- Executed through the migration tool. Every fixture, credit and Treasury movement rolls back.
DO $test$
DECLARE a public.employees%rowtype; f public.employees%rowtype; w public.employees%rowtype; r jsonb; id uuid; g numeric; g2 numeric;
BEGIN
 BEGIN
  SELECT * INTO a FROM public.employees WHERE auth_user_id IS NOT NULL AND role IN ('Admin','Administrator','Super Admin','Managing Director') AND lower(status)='active' AND disabled IS NOT TRUE ORDER BY email LIMIT 1;
  SELECT * INTO f FROM public.employees e WHERE auth_user_id IS NOT NULL AND e.id<>a.id AND role IN ('Admin','Administrator','Super Admin','Managing Director') AND lower(status)='active' AND disabled IS NOT TRUE ORDER BY email LIMIT 1;
  SELECT * INTO w FROM public.employees e WHERE auth_user_id IS NOT NULL AND e.id NOT IN (a.id,f.id) AND lower(status)='active' AND disabled IS NOT TRUE AND public.get_unified_user_id(email)=auth_user_id::text ORDER BY email LIMIT 1;
  IF a.id IS NULL OR f.id IS NULL OR w.id IS NULL THEN RAISE EXCEPTION 'Gift fixtures unavailable'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a.auth_user_id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.auth_user_id,'role','authenticated')::text,true);
  r:=public.christmas_gift_action('review',w.id,75,'Rollback-only full-year management assessment'); id:=(r#>>'{award,id}')::uuid;
  IF r->>'ok'<>'true' OR (r->>'amount')::int<>150000 THEN RAISE EXCEPTION '75 percent was not UGX 150,000: %',r; END IF;
  IF public.christmas_gift_action('review',w.id,80,'Duplicate rollback assessment')->>'ok'<>'false' THEN RAISE EXCEPTION 'Second award allowed'; END IF;
  IF public.christmas_gift_action('approve',NULL,NULL,NULL,id)->>'ok'<>'false' THEN RAISE EXCEPTION 'Reviewer approved own award'; END IF;
  PERFORM set_config('request.jwt.claim.sub',f.auth_user_id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.auth_user_id,'role','authenticated')::text,true);
  IF public.christmas_gift_action('approve',NULL,NULL,NULL,id)->>'ok'<>'true' THEN RAISE EXCEPTION 'Separate Finance approval failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',w.auth_user_id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',w.auth_user_id,'role','authenticated')::text,true);
  IF now()<'2026-12-18T00:00:00+03:00' AND public.christmas_gift_action('claim',NULL,NULL,NULL,id)->>'ok'<>'false' THEN RAISE EXCEPTION 'Gift opened before 18 December'; END IF;
  IF public.christmas_gift_date_open('2026-12-17T20:59:59Z') OR NOT public.christmas_gift_date_open('2026-12-17T21:00:00Z') THEN RAISE EXCEPTION 'Wrong Uganda start time'; END IF;
  UPDATE public.treasury_accounts SET balance=balance+150000 WHERE code='general'; SELECT balance INTO g FROM public.treasury_accounts WHERE code='general';
  -- Simulate the opening date inside this rolled-back test only.
  CREATE OR REPLACE FUNCTION public.christmas_gift_date_open(p_now timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT true $$;
  r:=public.christmas_gift_action('claim',NULL,NULL,NULL,id); IF r->>'ok'<>'true' THEN RAISE EXCEPTION 'Claim failed: %',r; END IF;
  IF public.christmas_gift_action('claim',NULL,NULL,NULL,id)->>'already_paid'<>'true' THEN RAISE EXCEPTION 'Replay not identified'; END IF;
  SELECT balance INTO g2 FROM public.treasury_accounts WHERE code='general'; IF g-g2<>150000 THEN RAISE EXCEPTION 'General Account draw was %',g-g2; END IF;
  IF (SELECT count(*) FROM public.ledger_entries WHERE reference=(r->>'reference') AND amount=150000)<>1 THEN RAISE EXCEPTION 'Wallet credit count wrong'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback successful Christmas gift tests';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END $test$;
