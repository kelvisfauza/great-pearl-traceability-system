-- Statement-only representation of audited failed wallet attempts.
-- Never insert these lines into the wallet ledger or trigger a second refund.
CREATE SCHEMA IF NOT EXISTS wallet_statement_private;
REVOKE ALL ON SCHEMA wallet_statement_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA wallet_statement_private TO authenticated;

CREATE OR REPLACE FUNCTION wallet_statement_private.archived_withdrawal_lines()
RETURNS SETOF public.ledger_entries
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH permitted AS (
    SELECT (select auth.uid())::text AS uid,
      coalesce((select public.user_has_permission('Finance')), false)
        OR coalesce((select public.is_current_user_admin()), false) AS can_read_all
  ), archived AS (
    SELECT a.id audit_id, a.created_at reversed_at, a.action, a.record_id,
           e.*
    FROM public.audit_logs a
    CROSS JOIN permitted p
    CROSS JOIN LATERAL jsonb_populate_recordset(
      NULL::public.ledger_entries,
      CASE
        WHEN a.action='WALLET_ATTEMPT_RELEASED'
          AND jsonb_typeof(a.record_data->'removed_ledger_entries')='array'
          THEN a.record_data->'removed_ledger_entries'
        WHEN a.action='FAILED_WITHDRAWAL_INTEREST_RESTORED'
          AND jsonb_typeof(a.record_data->'original_interest_entries')='array'
          THEN a.record_data->'original_interest_entries'
        ELSE '[]'::jsonb
      END
    ) e
    WHERE p.uid IS NOT NULL AND (e.user_id=p.uid OR p.can_read_all)
      AND a.table_name='ledger_entries'
      AND e.id IS NOT NULL AND e.user_id IS NOT NULL
      AND e.reference IS NOT NULL AND e.amount<0
      AND e.created_at IS NOT NULL AND e.created_at <= a.created_at
      AND (
        (a.action='WALLET_ATTEMPT_RELEASED' AND (
          (e.source_category='WITHDRAWAL' AND e.entry_type='WITHDRAWAL' AND e.reference=a.record_id)
          OR (e.source_category='WITHDRAW_FEE' AND e.entry_type IN ('FEE','WITHDRAW_FEE','GOSENTE_FEE') AND e.reference=a.record_id||'-FEE')
        ))
        OR (a.action='FAILED_WITHDRAWAL_INTEREST_RESTORED' AND e.source_category IN ('OVERDRAFT_INTEREST','OVERDRAFT_PENALTY') AND e.entry_type='WITHDRAWAL')
      )
      -- If the operational ledger ever contains this original again, suppress BOTH display rows.
      AND NOT EXISTS (SELECT 1 FROM public.ledger_entries l WHERE l.id=e.id OR l.reference=e.reference)
  ), unique_archives AS (
    SELECT DISTINCT ON (id) *,
      CASE source_category WHEN 'WITHDRAWAL' THEN 'Failed withdrawal'
        WHEN 'WITHDRAW_FEE' THEN 'Withdrawal service fee'
        WHEN 'OVERDRAFT_INTEREST' THEN 'Overdraft interest'
        WHEN 'OVERDRAFT_PENALTY' THEN 'Overdraft penalty'
        ELSE 'Wallet charge' END AS label
    FROM archived ORDER BY id, reversed_at, audit_id
  )
  -- Exact signed original plus exact inverse on the audited restoration date.
  -- No operational ledger write, payment or balance mutation.
  SELECT id,user_id,entry_type,amount,reference,
    jsonb_build_object('description',label||' (reversed)','statement_archive',true,'reversed','true','restored_at',reversed_at,'original_reference',reference),
    created_at,reversed_at,source_category,coalesce(is_hidden,false)
  FROM unique_archives
  UNION ALL
  SELECT md5('wallet-statement-reversal:'||id::text)::uuid,user_id,'REVERSAL',-amount,
    'STATEMENT-REV-'||reference,
    jsonb_build_object('description',label||' reversal','statement_archive',true,'reverses_reference',reference,'original_transaction_id',id,'original_date',created_at),
    reversed_at,reversed_at,'REFUND',coalesce(is_hidden,false)
  FROM unique_archives
$$;
REVOKE ALL ON FUNCTION wallet_statement_private.archived_withdrawal_lines() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION wallet_statement_private.archived_withdrawal_lines() TO authenticated;

-- The ordinary ledger keeps its existing RLS. Archival rows use the same owner/Finance/admin rules.
CREATE OR REPLACE VIEW public.wallet_statement_entries WITH (security_invoker=true) AS
SELECT id,user_id,entry_type,amount,reference,metadata,created_at,updated_at,source_category,is_hidden
FROM public.ledger_entries
UNION ALL
SELECT id,user_id,entry_type,amount,reference,metadata,created_at,updated_at,source_category,is_hidden
FROM wallet_statement_private.archived_withdrawal_lines();
REVOKE ALL ON public.wallet_statement_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.wallet_statement_entries TO authenticated;

