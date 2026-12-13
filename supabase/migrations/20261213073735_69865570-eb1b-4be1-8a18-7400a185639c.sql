ALTER TABLE public.overdraft_accounts
  ADD COLUMN IF NOT EXISTS charges_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS charges_paused_at timestamptz,
  ADD COLUMN IF NOT EXISTS charges_paused_by text,
  ADD COLUMN IF NOT EXISTS charges_paused_reason text;

CREATE OR REPLACE FUNCTION public.overdraft_daily_maintenance()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  v_interest numeric;
  v_new_out numeric;
  v_ledger_id uuid;
  v_accrued int := 0;
  v_penalties int := 0;
  v_paused int := 0;
  v_failed jsonb := '[]'::jsonb;
  v_rate_bps int;
  v_days int;
  v_is_penalty boolean;
  v_ref text;
  v_desc text;
  v_wallet_balance numeric;
  v_charge_base numeric;
  v_first_neg timestamptz;
BEGIN
  FOR r IN
    SELECT oa.id, oa.user_id
      FROM public.overdraft_accounts oa
     WHERE oa.status = 'active'
       AND oa.first_negative_at IS NULL
       AND COALESCE((SELECT SUM(le.amount) FROM public.ledger_entries le WHERE le.user_id::text = oa.user_id::text), 0) < 0
  LOOP
    WITH running AS (
      SELECT le.created_at, le.id,
             SUM(le.amount) OVER (ORDER BY le.created_at, le.id) AS bal
      FROM public.ledger_entries le
      WHERE le.user_id::text = r.user_id::text
    )
    SELECT MIN(created_at) INTO v_first_neg
      FROM running
     WHERE bal < 0
       AND created_at > COALESCE((SELECT MAX(created_at) FROM running WHERE bal >= 0), '1900-01-01'::timestamptz);

    IF v_first_neg IS NOT NULL THEN
      UPDATE public.overdraft_accounts
         SET first_negative_at = v_first_neg,
             interest_rate_bps = GREATEST(COALESCE(interest_rate_bps, 120), 120),
             updated_at = now()
       WHERE id = r.id;
    END IF;
  END LOOP;

  UPDATE public.overdraft_accounts oa
     SET first_negative_at = NULL,
         outstanding_balance = 0,
         updated_at = now()
   WHERE oa.status = 'active'
     AND oa.first_negative_at IS NOT NULL
     AND COALESCE((SELECT SUM(le.amount) FROM public.ledger_entries le WHERE le.user_id::text = oa.user_id::text), 0) >= 0;

  FOR r IN
    SELECT * FROM public.overdraft_accounts
     WHERE status = 'active'
       AND (
         outstanding_balance > 0
         OR COALESCE((SELECT SUM(le.amount) FROM public.ledger_entries le WHERE le.user_id::text = overdraft_accounts.user_id::text), 0) < 0
       )
  LOOP
    BEGIN
      IF COALESCE(r.charges_paused, false) THEN
        v_paused := v_paused + 1;
        CONTINUE;
      END IF;

      SELECT COALESCE(SUM(le.amount), 0)
        INTO v_wallet_balance
      FROM public.ledger_entries le
      WHERE le.user_id::text = r.user_id::text;

      v_charge_base := GREATEST(COALESCE(r.outstanding_balance, 0), GREATEST(0, -v_wallet_balance));
      IF v_charge_base <= 0 THEN CONTINUE; END IF;

      v_days := COALESCE(EXTRACT(DAY FROM (now() - r.first_negative_at))::int, 0);

      IF v_days >= 5 THEN
        v_rate_bps := 1000;
        v_is_penalty := true;
        v_ref := 'OD-PEN-' || r.id::text || '-' || to_char(now(),'YYYYMMDD');
        v_desc := 'Overdraft penalty (10%/day after 5 days outstanding)';
      ELSE
        v_rate_bps := COALESCE(r.interest_rate_bps, 120);
        v_is_penalty := false;
        v_ref := 'OD-INT-' || r.id::text || '-' || to_char(now(),'YYYYMMDD');
        v_desc := 'Daily overdraft charge (' || round(v_rate_bps::numeric/100, 2)::text || '%/day)';
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.ledger_entries le
        WHERE le.user_id::text = r.user_id::text AND le.reference = v_ref
      ) THEN
        CONTINUE;
      END IF;

      v_interest := round(v_charge_base * (v_rate_bps::numeric / 10000), 0);
      IF v_interest > 0 THEN
        INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, metadata, source_category)
        VALUES (
          r.user_id::text, 'WITHDRAWAL', -v_interest, v_ref,
          jsonb_build_object('type', CASE WHEN v_is_penalty THEN 'overdraft_penalty' ELSE 'overdraft_interest' END,
                             'overdraft_account_id', r.id,
                             'rate_bps', v_rate_bps,
                             'days_outstanding', v_days,
                             'is_penalty', v_is_penalty,
                             'charge_base', v_charge_base,
                             'wallet_balance_before_charge', v_wallet_balance,
                             'account_outstanding_before_charge', COALESCE(r.outstanding_balance, 0),
                             'bypass_treasury_check', true,
                             'description', v_desc),
          CASE WHEN v_is_penalty THEN 'OVERDRAFT_PENALTY' ELSE 'OVERDRAFT_INTEREST' END
        ) RETURNING id INTO v_ledger_id;

        v_new_out := GREATEST(COALESCE(r.outstanding_balance, 0), GREATEST(0, -v_wallet_balance)) + v_interest;
        UPDATE public.overdraft_accounts
           SET outstanding_balance = v_new_out,
               total_interest = COALESCE(total_interest,0) + v_interest,
               last_interest_at = now(),
               updated_at = now()
         WHERE id = r.id;

        INSERT INTO public.overdraft_transactions
          (account_id, user_id, transaction_type, amount, balance_after, ledger_entry_id, reference, metadata)
        VALUES
          (r.id, r.user_id, CASE WHEN v_is_penalty THEN 'penalty' ELSE 'interest' END,
           v_interest, v_new_out, v_ledger_id,
           CASE WHEN v_is_penalty THEN 'DAILY-PEN' ELSE 'DAILY-INT' END,
           jsonb_build_object('rate_bps', v_rate_bps,
                              'days_outstanding', v_days,
                              'is_penalty', v_is_penalty,
                              'charge_base', v_charge_base,
                              'wallet_balance_before_charge', v_wallet_balance));

        IF v_is_penalty THEN v_penalties := v_penalties + 1; ELSE v_accrued := v_accrued + 1; END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed || jsonb_build_object('account_id', r.id, 'email', r.employee_email, 'error', SQLERRM);
    END;
  END LOOP;

  UPDATE public.overdraft_accounts
     SET frozen = true, updated_at = now()
   WHERE status = 'active'
     AND outstanding_balance > 0
     AND frozen = false
     AND first_negative_at < now() - interval '30 days';

  RETURN jsonb_build_object('ok', true, 'accrued', v_accrued, 'penalties', v_penalties, 'charges_paused', v_paused, 'failed', v_failed);
END;
$function$;

DO $$
DECLARE
  v_account public.overdraft_accounts%ROWTYPE;
BEGIN
  UPDATE public.overdraft_accounts
     SET charges_paused = true,
         charges_paused_at = now(),
         charges_paused_by = 'Fauza Kelvis',
         charges_paused_reason = 'Owner request 13 December 2026: stop accumulating daily overdraft charges',
         updated_at = now()
   WHERE id = 'ff89948e-9a09-4c3e-b39f-b03acb72a771'
     AND user_id = 'e400bc7b-be01-4654-b9b7-7f30334e87e8'
     AND employee_email = 'onesmusrubambura@greatpearlcoffee.com'
  RETURNING * INTO v_account;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onesmus overdraft account identity did not match; no charge pause applied';
  END IF;

  INSERT INTO public.audit_logs(action, table_name, record_id, record_data, reason, performed_by, department)
  VALUES (
    'OVERDRAFT_CHARGES_PAUSED',
    'overdraft_accounts',
    v_account.id::text,
    jsonb_build_object(
      'employee_name', v_account.employee_name,
      'employee_email', v_account.employee_email,
      'outstanding_balance', v_account.outstanding_balance,
      'charges_paused', true,
      'past_charges_reversed', false,
      'normal_loan_repayments_changed', false
    ),
    'Stop future daily overdraft interest and penalties for Onesmus; preserve posted charges and debt',
    'Fauza Kelvis',
    'Treasury'
  );
END;
$$;