-- Which ledger rows count toward the wallet balance staff see.
-- Keep in step with public.get_effective_wallet_balance.
CREATE OR REPLACE FUNCTION public.ledger_entry_counts_in_wallet(p_entry_type text, p_metadata jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $fn$
  SELECT p_entry_type IN (
      'LOYALTY_REWARD','BONUS','DEPOSIT','WITHDRAWAL','ADJUSTMENT','REVERSAL',
      'MONTHLY_SALARY','ADVANCE_RECOVERY','LOAN_DISBURSEMENT','LOAN_REPAYMENT','LOAN_RECOVERY',
      'LOAN_RECOVERY_REVERSAL','ADVANCE_RECOVERY_REVERSAL','REFUND','CREDIT',
      'HOST_MEETING_BONUS','MEETING_ATTENDANCE_BONUS',
      'FEE','WITHDRAW_FEE','GOSENTE_FEE'
    )
    AND NOT (
      COALESCE(p_metadata->>'allowance_type', '') IN ('airtime_allowance', 'data_allowance')
      AND p_entry_type IN ('DEPOSIT', 'PAYOUT')
    );
$fn$;

CREATE OR REPLACE FUNCTION public.wallet_effective_balance_before(p_user_id text, p_before timestamptz)
RETURNS numeric
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT COALESCE(SUM(le.amount), 0)
  FROM public.ledger_entries le
  WHERE le.user_id = p_user_id
    AND le.created_at < p_before
    AND public.ledger_entry_counts_in_wallet(le.entry_type::text, le.metadata);
$fn$;

REVOKE ALL ON FUNCTION public.wallet_effective_balance_before(text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_effective_balance_before(text, timestamptz) TO service_role;

-- 2.75% access fee on the overdraft-funded part of confirmed approved withdrawals.
-- Runs after the payout is confirmed so failed-payout refunds are never affected.
-- One fee per withdrawal (reference OD-FEE-WD-<principal ledger id>).
CREATE OR REPLACE FUNCTION public.overdraft_charge_withdrawal_access_fees(p_since timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  r RECORD;
  v_since timestamptz;
  v_before numeric;
  v_total numeric;
  v_part numeric;
  v_fee numeric;
  v_ledger_id uuid;
  v_wallet numeric;
  v_out numeric;
  v_count int := 0;
  v_sum numeric := 0;
  v_failed jsonb := '[]'::jsonb;
BEGIN
  -- Without an explicit start, never reach back before this rule went live.
  v_since := COALESCE(p_since, GREATEST(now() - interval '3 days', timestamptz '2026-12-19 06:30:00+00'));

  FOR r IN
    SELECT le.id, le.user_id, le.created_at, le.reference, -le.amount AS principal,
           le.metadata->>'approval_request_id' AS request_id,
           COALESCE((SELECT -f.amount FROM public.ledger_entries f
                      WHERE f.reference = le.reference || '-FEE' AND f.user_id = le.user_id LIMIT 1), 0) AS service_fee,
           oa.id AS account_id, oa.user_id AS account_user
      FROM public.ledger_entries le
      JOIN public.approval_requests ar ON ar.id::text = le.metadata->>'approval_request_id'
      JOIN public.overdraft_accounts oa ON oa.user_id::text = le.user_id AND oa.status = 'active'
     WHERE le.reference LIKE 'WD-APPROVAL-%'
       AND le.source_category = 'WITHDRAWAL'
       AND le.entry_type::text = 'WITHDRAWAL'
       AND le.amount < 0
       AND le.created_at >= v_since
       AND ar.payout_completed_at IS NOT NULL
       AND COALESCE(ar.details->'payout_verification'->>'status', 'successful') = 'successful'
       AND NOT EXISTS (SELECT 1 FROM public.ledger_entries x WHERE x.reference = 'OD-FEE-WD-' || le.id::text)
     ORDER BY le.created_at, le.id
  LOOP
    BEGIN
      v_before := public.wallet_effective_balance_before(r.user_id, r.created_at);
      v_total := r.principal + r.service_fee;
      v_part := LEAST(v_total, GREATEST(0, v_total - GREATEST(v_before, 0)));
      IF v_part <= 0 THEN CONTINUE; END IF;
      v_fee := round(v_part * 0.0275);
      IF v_fee <= 0 THEN CONTINUE; END IF;

      INSERT INTO public.ledger_entries (user_id, entry_type, amount, reference, source_category, metadata)
      VALUES (
        r.user_id, 'WITHDRAWAL', -v_fee, 'OD-FEE-WD-' || r.id::text, 'OVERDRAFT_FEE',
        jsonb_build_object(
          'type', 'overdraft_fee',
          'overdraft_account_id', r.account_id,
          'fee_rate', 0.0275,
          'draw_amount', v_part,
          'withdrawal_ledger_id', r.id,
          'withdrawal_reference', r.reference,
          'approval_request_id', r.request_id,
          'description', 'Overdraft 2.75% access fee on UGX ' || to_char(v_part, 'FM999,999,999,990') || ' drawn for a withdrawal'
        )
      ) RETURNING id INTO v_ledger_id;

      v_wallet := COALESCE(public.get_effective_wallet_balance(r.user_id), 0);
      v_out := GREATEST(0, -v_wallet);

      UPDATE public.overdraft_accounts
         SET outstanding_balance = v_out,
             total_drawn = COALESCE(total_drawn, 0) + v_part,
             last_used_at = GREATEST(COALESCE(last_used_at, r.created_at), r.created_at),
             updated_at = now()
       WHERE id = r.account_id;

      INSERT INTO public.overdraft_transactions
        (account_id, user_id, transaction_type, amount, balance_after, ledger_entry_id, reference, metadata)
      VALUES
        (r.account_id, r.account_user, 'draw', v_part, v_out, r.id, 'OD-WD-' || r.id::text,
         jsonb_build_object('mode', 'negative_wallet', 'reason', 'Approved withdrawal', 'withdrawal_reference', r.reference,
                            'fee_amount', v_fee, 'fee_rate', 0.0275)),
        (r.account_id, r.account_user, 'fee', v_fee, v_out, v_ledger_id, 'OD-WD-FEE-' || r.id::text,
         jsonb_build_object('draw_amount', v_part, 'fee_rate', 0.0275, 'withdrawal_reference', r.reference));

      v_count := v_count + 1;
      v_sum := v_sum + v_fee;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed || jsonb_build_object('ledger_id', r.id, 'error', SQLERRM);
    END;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'charged', v_count, 'total_fees', v_sum, 'failed', v_failed);
END;
$fn$;

REVOKE ALL ON FUNCTION public.overdraft_charge_withdrawal_access_fees(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.overdraft_charge_withdrawal_access_fees(timestamptz) TO service_role;

-- Keep the overdraft account in step with the wallet balance staff see.
CREATE OR REPLACE FUNCTION public.sync_overdraft_outstanding_from_wallet(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_bal numeric;
BEGIN
  v_bal := COALESCE(public.get_effective_wallet_balance(p_user_id::text), 0);

  UPDATE public.overdraft_accounts
  SET outstanding_balance = GREATEST(0, -v_bal),
      updated_at = now()
  WHERE user_id::text = p_user_id::text AND status = 'active';
END;
$function$;

-- Nightly overdraft charges: use the wallet balance staff see, not the sum of every ledger row.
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
  v_access jsonb := NULL;
BEGIN
  -- Access fees for confirmed withdrawals that used overdraft.
  BEGIN
    v_access := public.overdraft_charge_withdrawal_access_fees(NULL);
  EXCEPTION WHEN OTHERS THEN
    v_access := jsonb_build_object('ok', false, 'error', SQLERRM);
  END;

  FOR r IN
    SELECT oa.id, oa.user_id
      FROM public.overdraft_accounts oa
     WHERE oa.status = 'active'
       AND oa.first_negative_at IS NULL
       AND COALESCE(public.get_effective_wallet_balance(oa.user_id::text), 0) < 0
  LOOP
    WITH running AS (
      SELECT le.created_at, le.id,
             SUM(le.amount) OVER (ORDER BY le.created_at, le.id) AS bal
      FROM public.ledger_entries le
      WHERE le.user_id::text = r.user_id::text
        AND public.ledger_entry_counts_in_wallet(le.entry_type::text, le.metadata)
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
     AND COALESCE(public.get_effective_wallet_balance(oa.user_id::text), 0) >= 0;

  FOR r IN
    SELECT * FROM public.overdraft_accounts
     WHERE status = 'active'
       AND (
         outstanding_balance > 0
         OR COALESCE(public.get_effective_wallet_balance(overdraft_accounts.user_id::text), 0) < 0
       )
  LOOP
    BEGIN
      IF COALESCE(r.charges_paused, false) THEN
        v_paused := v_paused + 1;
        CONTINUE;
      END IF;

      v_wallet_balance := COALESCE(public.get_effective_wallet_balance(r.user_id::text), 0);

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

  RETURN jsonb_build_object('ok', true, 'accrued', v_accrued, 'penalties', v_penalties, 'charges_paused', v_paused, 'failed', v_failed, 'access_fees', v_access);
END;
$function$;