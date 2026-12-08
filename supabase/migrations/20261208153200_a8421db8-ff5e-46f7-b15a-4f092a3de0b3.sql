CREATE FUNCTION public.guard_christmas_gift_credit() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.metadata->>'type'='christmas_wallet_gift' AND current_setting('christmas_gifts_private.claim',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'Christmas gifts require the guarded award claim'; END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_christmas_gift_credit BEFORE INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.guard_christmas_gift_credit();
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('christmas_gifts_private.christmas_gift_action(text,uuid,numeric,text,uuid)'::regprocedure);
 d:=replace(d,'IF v_bal IS NULL OR v_bal<a.amount THEN RETURN', 'IF v_bal IS NULL OR v_bal<a.amount THEN PERFORM public.treasury_raise_alert(''general'',a.amount,v_reference,''General Account needs funding for a Christmas gift'',jsonb_build_object(''gift_award_id'',a.id)); RETURN');
 d:=replace(d,'INSERT INTO public.ledger_entries(user_id,entry_type,amount,source_category,reference,metadata)', 'PERFORM set_config(''christmas_gifts_private.claim'',''yes'',true); INSERT INTO public.ledger_entries(user_id,entry_type,amount,source_category,reference,metadata)');
 d:=replace(d,'IF v_ledger IS NULL THEN', 'PERFORM set_config(''christmas_gifts_private.claim'','''',true); IF v_ledger IS NULL THEN');
 EXECUTE d;
END $$;