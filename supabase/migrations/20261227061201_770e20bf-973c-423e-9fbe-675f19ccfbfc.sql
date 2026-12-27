create or replace function public.drop_free_service_fees()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  -- Balance checks are free (26 Dec 2026). Statements are paid (31 Oct 2026): their charge must be recorded.
  if new.entry_type='WITHDRAWAL' and coalesce(new.metadata::jsonb->>'source','') = 'balance_check_fee' then
    return null;
  end if;
  return new;
end $$;
revoke execute on function public.drop_free_service_fees() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.charge_statement_fee(p_user_id text, p_period_from text, p_period_to text, p_amount integer DEFAULT 500, p_pages integer DEFAULT 1, p_kind text DEFAULT 'statement'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_uid text := (auth.uid())::text;
  v_caller_email text;
  v_unified_id text;
  v_ref text := 'STMT-FEE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_rows integer;
BEGIN
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Invalid statement fee amount';
  END IF;
  IF p_pages IS NULL OR p_pages <= 0 OR p_pages > 200 THEN
    RAISE EXCEPTION 'Invalid page count';
  END IF;
  IF p_kind NOT IN ('statement', 'print') THEN
    RAISE EXCEPTION 'Invalid fee kind';
  END IF;

  SELECT email INTO v_caller_email FROM auth.users WHERE id = auth.uid();
  BEGIN
    v_unified_id := public.get_unified_user_id(v_caller_email);
  EXCEPTION WHEN OTHERS THEN
    v_unified_id := v_caller_uid;
  END;
  IF v_unified_id IS NULL THEN v_unified_id := v_caller_uid; END IF;

  IF p_user_id IS NOT NULL AND p_user_id <> v_unified_id AND p_user_id <> v_caller_uid THEN
    RAISE EXCEPTION 'Cannot charge statement fee for another user';
  END IF;

  INSERT INTO public.ledger_entries (
    user_id, entry_type, source_category, amount, reference, metadata
  ) VALUES (
    v_unified_id,
    'WITHDRAWAL',
    'STATEMENT_FEE',
    -p_amount,
    v_ref,
    jsonb_build_object(
      'source', 'statement_fee',
      'description', CASE WHEN p_kind = 'print' THEN 'Statement Print Charge' ELSE 'Transaction Statement Charge' END,
      'period', p_period_from || ' to ' || p_period_to,
      'pages', p_pages,
      'kind', p_kind,
      'bypass_treasury_check', true
    )
  );
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Statement fee was not recorded';
  END IF;

  RETURN jsonb_build_object('ok', true, 'reference', v_ref, 'user_id', v_unified_id, 'amount', p_amount);
END;
$function$;