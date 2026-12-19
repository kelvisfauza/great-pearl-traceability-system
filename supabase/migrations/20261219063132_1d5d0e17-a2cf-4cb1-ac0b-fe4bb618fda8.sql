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
    SELECT DISTINCT ON (le.created_at, le.id)
           le.id, le.user_id, le.created_at, le.reference, -le.amount AS principal,
           le.metadata->>'approval_request_id' AS request_id,
           COALESCE((SELECT -f.amount FROM public.ledger_entries f
                      WHERE f.reference = le.reference || '-FEE' AND f.user_id = le.user_id LIMIT 1), 0) AS service_fee,
           oa.id AS account_id, oa.user_id AS account_user
      FROM public.ledger_entries le
      JOIN public.overdraft_accounts oa ON oa.user_id::text = le.user_id AND oa.status = 'active'
      LEFT JOIN public.approval_requests ar
             ON le.reference LIKE 'WD-APPROVAL-%' AND ar.id::text = le.metadata->>'approval_request_id'
      LEFT JOIN public.admin_approval_codes ac
             ON le.reference LIKE 'FIN-WD-%' AND ac.ledger_reference = le.reference
     WHERE (le.reference LIKE 'WD-APPROVAL-%' OR le.reference LIKE 'FIN-WD-%')
       AND le.source_category = 'WITHDRAWAL'
       AND le.entry_type::text = 'WITHDRAWAL'
       AND le.amount < 0
       AND le.created_at >= v_since
       AND (
         -- approved withdrawal request: payout confirmed
         (ar.id IS NOT NULL AND ar.payout_completed_at IS NOT NULL
            AND COALESCE(ar.details->'payout_verification'->>'status', 'successful') = 'successful')
         -- Finance wallet withdrawal: payout has stood for a day
         OR (ac.id IS NOT NULL AND ac.payout_status IN ('sent', 'cash_disbursed')
            AND le.created_at < now() - interval '24 hours')
       )
       AND NOT EXISTS (SELECT 1 FROM public.ledger_entries x WHERE x.reference = 'OD-FEE-WD-' || le.id::text)
     ORDER BY le.created_at, le.id
  LOOP
    BEGIN
      IF EXISTS (SELECT 1 FROM public.ledger_entries x WHERE x.reference = 'OD-FEE-WD-' || r.id::text) THEN
        CONTINUE;
      END IF;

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
         jsonb_build_object('mode', 'negative_wallet', 'reason', 'Withdrawal', 'withdrawal_reference', r.reference,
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