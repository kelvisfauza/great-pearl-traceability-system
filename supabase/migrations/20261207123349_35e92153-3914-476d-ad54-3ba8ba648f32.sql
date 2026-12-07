CREATE OR REPLACE FUNCTION public.trigger_sync_overdraft_recovery_from_wallet()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- Lunch allowance pass-through credits leave immediately to the phone; never recover overdraft from them.
  IF COALESCE(NEW.metadata->>'subtype','') = 'lunch_allowance_passthrough' THEN RETURN NEW; END IF;
  IF NEW.amount > 0
     AND COALESCE(NEW.source_category, '') NOT IN ('OVERDRAFT_DRAW', 'OVERDRAFT_RECOVERY', 'OVERDRAFT_INTEREST') THEN
    PERFORM public.sync_overdraft_recovery_from_wallet(NEW.user_id, NEW.id, NEW.amount);
  END IF;
  RETURN NEW;
END;
$function$;