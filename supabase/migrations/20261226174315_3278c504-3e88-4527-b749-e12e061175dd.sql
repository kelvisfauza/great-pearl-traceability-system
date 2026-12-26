CREATE OR REPLACE FUNCTION public.balance_check_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := (auth.uid())::text;
  v_email text;
  v_unified text;
  v_today date := ((now() AT TIME ZONE 'Africa/Kampala')::date);
  v_checks int := 0;
  v_fees numeric := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  BEGIN
    v_unified := public.get_unified_user_id(v_email);
  EXCEPTION WHEN OTHERS THEN
    v_unified := v_uid;
  END;
  IF v_unified IS NULL THEN v_unified := v_uid; END IF;

  SELECT count(*), COALESCE(sum(fee_charged),0) INTO v_checks, v_fees
  FROM public.balance_check_log
  WHERE user_id = v_unified AND check_date = v_today;

  -- Viewing the balance is free (owner's decision, 26 Dec 2026).
  RETURN jsonb_build_object(
    'checks_today', v_checks,
    'fees_today', v_fees,
    'next_fee', 0,
    'daily_cap', 0
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.charge_balance_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := (auth.uid())::text;
  v_email text;
  v_unified text;
  v_today date := ((now() AT TIME ZONE 'Africa/Kampala')::date);
  v_checks int := 0;
  v_fees numeric := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  BEGIN
    v_unified := public.get_unified_user_id(v_email);
  EXCEPTION WHEN OTHERS THEN
    v_unified := v_uid;
  END;
  IF v_unified IS NULL THEN v_unified := v_uid; END IF;

  SELECT count(*), COALESCE(sum(fee_charged),0)
    INTO v_checks, v_fees
  FROM public.balance_check_log
  WHERE user_id = v_unified AND check_date = v_today;

  -- Viewing the balance is free (owner's decision, 26 Dec 2026): the look is noted, nothing is charged.
  INSERT INTO public.balance_check_log (user_id, user_email, check_date, fee_charged, reference)
  VALUES (v_unified, v_email, v_today, 0, NULL);

  RETURN jsonb_build_object(
    'ok', true,
    'fee', 0,
    'checks_today', v_checks + 1,
    'fees_today', v_fees,
    'free_check_used', v_checks >= 1,
    'cap_reached', false,
    'daily_cap', 0,
    'reference', NULL
  );
END;
$function$;