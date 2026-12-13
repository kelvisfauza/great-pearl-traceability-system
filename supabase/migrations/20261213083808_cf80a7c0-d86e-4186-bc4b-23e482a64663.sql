CREATE OR REPLACE FUNCTION public.guard_frozen_wallet_withdrawal_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  r jsonb := to_jsonb(NEW);
  v_email text;
  v_user_id text;
  v_employee record;
BEGIN
  IF TG_TABLE_NAME = 'approval_requests' AND NOT (
    lower(coalesce(r->>'type','')) = 'withdrawal request'
    OR lower(coalesce(r->'details'->>'request_type','')) = 'withdrawal'
    OR lower(coalesce(r->'details'->>'is_withdrawal','')) = 'true'
  ) THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'money_requests' AND lower(coalesce(r->>'request_type','')) <> 'withdrawal' THEN RETURN NEW; END IF;
  v_email := nullif(trim(CASE WHEN TG_TABLE_NAME='approval_requests' THEN r->>'requestedby' WHEN TG_TABLE_NAME='bank_deposit_requests' THEN r->>'employee_email' ELSE coalesce(r->>'requester_email', r->>'requested_by') END),'');
  v_user_id := nullif(trim(CASE WHEN TG_TABLE_NAME='approval_requests' THEN r->'details'->>'user_id' ELSE r->>'user_id' END),'');
  IF v_email IS NOT NULL THEN
    v_user_id := public.get_unified_user_id(lower(v_email));
  END IF;
  FOR v_employee IN
    SELECT e.wallet_frozen,e.wallet_frozen_reason FROM public.employees e
    WHERE (v_email IS NOT NULL AND lower(e.email)=lower(v_email))
      OR (v_user_id IS NOT NULL AND (e.auth_user_id::text=v_user_id OR e.id::text=v_user_id OR lower(e.email)=lower(v_user_id)))
    FOR SHARE
  LOOP
    IF coalesce(v_employee.wallet_frozen,false) THEN
      RAISE EXCEPTION USING ERRCODE='P0001',
        MESSAGE='Your wallet is frozen. You cannot submit withdrawal requests until an administrator unfreezes it.' || CASE WHEN nullif(trim(v_employee.wallet_frozen_reason),'') IS NOT NULL THEN ' Reason: ' || trim(v_employee.wallet_frozen_reason) ELSE '' END || ' Please contact Administration.';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_frozen_wallet_withdrawal_insert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER a_guard_frozen_wallet_withdrawal BEFORE INSERT ON public.approval_requests FOR EACH ROW EXECUTE FUNCTION public.guard_frozen_wallet_withdrawal_insert();
CREATE TRIGGER a_guard_frozen_wallet_withdrawal BEFORE INSERT ON public.bank_deposit_requests FOR EACH ROW EXECUTE FUNCTION public.guard_frozen_wallet_withdrawal_insert();
CREATE TRIGGER a_guard_frozen_wallet_withdrawal BEFORE INSERT ON public.instant_withdrawals FOR EACH ROW EXECUTE FUNCTION public.guard_frozen_wallet_withdrawal_insert();
CREATE TRIGGER a_guard_frozen_wallet_withdrawal BEFORE INSERT ON archive.money_requests FOR EACH ROW EXECUTE FUNCTION public.guard_frozen_wallet_withdrawal_insert();