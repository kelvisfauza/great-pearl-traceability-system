CREATE INDEX loyalty_arrears_receipts_ledger_id_idx ON public.loyalty_arrears_receipts(ledger_id);
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.apply_loyalty_arrears(uuid)'::regprocedure) INTO definition;
 definition:=replace(definition,'value->>''id''||'':''||value->>''amount''','(value->>''id'')||'':''||(value->>''amount'')');
 EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.credit_daily_loyalty(p_date date DEFAULT NULL::date)
RETURNS TABLE(user_id text,total numeric,items integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d date:=coalesce(p_date,(now() AT TIME ZONE 'Africa/Kampala')::date); r record; ref text; lid uuid; n integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('loyalty_credit_serialization'));
 IF public.loyalty_awards_suspended() OR public.loyalty_award_mode()='off' THEN RETURN; END IF;
 FOR r IN SELECT a.user_id AS uid,sum(a.amount) AS amount,count(*)::int AS item_count,array_agg(a.id ORDER BY a.id) AS ids
  FROM public.loyalty_daily_accruals a WHERE a.accrual_date=d AND a.credited=false AND a.amount>0 AND a.ledger_reference IS NULL GROUP BY a.user_id ORDER BY a.user_id LOOP
   IF EXISTS(SELECT 1 FROM public.loyalty_daily_accruals a WHERE a.id=ANY(r.ids) AND a.metadata->>'reference' IS NOT NULL AND EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.reference=a.metadata->>'reference')) THEN RAISE EXCEPTION 'Held accrual has an existing original wallet credit'; END IF;
   IF EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.metadata->'accrual_ids' ?| ARRAY(SELECT id::text FROM unnest(r.ids) id)) THEN RAISE EXCEPTION 'Held accrual already included in a saved credit'; END IF;
   ref:='LOYALTY-DAILY-'||d::text||'-'||left(r.uid,8);
   -- A same-day credit can precede later earnings. It is not evidence those later rows were paid.
   IF EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.reference=ref) THEN
     IF EXISTS(SELECT 1 FROM public.loyalty_daily_accruals a JOIN public.ledger_entries le ON le.reference=ref WHERE a.id=ANY(r.ids) AND a.created_at<=le.created_at) THEN RAISE EXCEPTION 'Ambiguous daily-credit inclusion; needs reconciliation'; END IF;
     ref:='LOYALTY-DAILY-'||d::text||'-'||md5(r.uid||':'||array_to_string(r.ids,','));
   END IF;
   lid:=NULL;
   INSERT INTO public.ledger_entries(user_id,entry_type,amount,reference,source_category,metadata)
    VALUES(r.uid,'LOYALTY_REWARD',r.amount,ref,'SYSTEM_AWARD',jsonb_build_object('daily_batch',true,'activity_count',r.item_count,'award_date',d,'accrual_ids',to_jsonb(r.ids),'description','Daily loyalty collection for '||d::text)) RETURNING id INTO lid;
   IF lid IS NULL OR NOT EXISTS(SELECT 1 FROM public.ledger_entries le WHERE le.id=lid AND le.user_id=r.uid AND le.amount=r.amount) THEN RAISE EXCEPTION 'Daily wallet credit was not saved'; END IF;
   UPDATE public.loyalty_daily_accruals a SET credited=true,credited_at=now(),ledger_reference=ref WHERE a.id=ANY(r.ids) AND a.credited=false;
   GET DIAGNOSTICS n=ROW_COUNT;
   IF n<>r.item_count THEN RAISE EXCEPTION 'Daily accrual capture changed'; END IF;
   user_id:=r.uid;total:=r.amount;items:=r.item_count;RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.credit_daily_loyalty(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_daily_loyalty(date) TO service_role;