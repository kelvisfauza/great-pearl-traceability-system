
-- 1. Suspended (disabled) staff no longer pass the Admin/HR/Finance check
CREATE OR REPLACE FUNCTION public.is_admin_hr_or_finance()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.auth_user_id = auth.uid()
      AND e.status = 'Active'
      AND COALESCE(e.disabled, false) = false
      AND (e.role = ANY (ARRAY['Super Admin','Administrator','Manager','HR','Finance','Finance Manager'])
           OR e.department = 'Human Resources'
           OR COALESCE(e.permissions, ARRAY[]::text[]) && ARRAY['Human Resources','Finance','Finance Management','Finance Approval','Administration'])
  );
$function$;

-- 2. Finance-lot backfill is a back-office routine only
REVOKE EXECUTE ON FUNCTION public.backfill_missing_finance_lots(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backfill_missing_finance_lots(date, date) TO service_role;

-- 3. HR cannot record their own attendance (which drives paid allowances)
DROP POLICY IF EXISTS "HR or Admins can insert attendance" ON public.attendance;
CREATE POLICY "HR or Admins can insert attendance" ON public.attendance FOR INSERT TO authenticated
WITH CHECK (is_current_user_admin() OR (user_has_permission('Human Resources'::text)
  AND lower(COALESCE(employee_email,'')) <> lower(COALESCE(auth.jwt() ->> 'email',''))
  AND employee_id::text IS DISTINCT FROM (SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid() LIMIT 1)));
DROP POLICY IF EXISTS "HR or Admins can update unlocked attendance" ON public.attendance;
CREATE POLICY "HR or Admins can update unlocked attendance" ON public.attendance FOR UPDATE TO authenticated
USING (((is_locked = false) OR (is_locked IS NULL)) AND (is_current_user_admin() OR (user_has_permission('Human Resources'::text)
  AND lower(COALESCE(employee_email,'')) <> lower(COALESCE(auth.jwt() ->> 'email','')))))
WITH CHECK (is_current_user_admin() OR (user_has_permission('Human Resources'::text)
  AND lower(COALESCE(employee_email,'')) <> lower(COALESCE(auth.jwt() ->> 'email',''))
  AND employee_id::text IS DISTINCT FROM (SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid() LIMIT 1)));

-- 4. HR cannot edit their own overtime review
DROP POLICY IF EXISTS "HR and admins can update overtime reviews" ON public.monthly_overtime_reviews;
CREATE POLICY "HR and admins can update overtime reviews" ON public.monthly_overtime_reviews FOR UPDATE TO authenticated
USING ((is_current_user_admin() OR user_has_permission('Human Resources'::text))
  AND lower(COALESCE(employee_email,'')) <> lower(COALESCE(auth.jwt() ->> 'email','')))
WITH CHECK ((is_current_user_admin() OR user_has_permission('Human Resources'::text))
  AND lower(COALESCE(employee_email,'')) <> lower(COALESCE(auth.jwt() ->> 'email','')));

-- 5. Administrators cannot create wallet operations on their own account
DROP POLICY IF EXISTS "Admins create admin wallet ops" ON public.admin_wallet_operations;
CREATE POLICY "Admins create admin wallet ops" ON public.admin_wallet_operations FOR INSERT TO authenticated
WITH CHECK ((initiated_by = auth.uid())
  AND target_user_id IS DISTINCT FROM auth.uid()::text
  AND lower(COALESCE(target_user_id,'')) <> lower(COALESCE(auth.jwt() ->> 'email',''))
  AND COALESCE(target_user_id,'') <> COALESCE(public.get_unified_user_id(auth.jwt() ->> 'email')::text, '')
  AND EXISTS (SELECT 1 FROM employees e WHERE e.email = (auth.jwt() ->> 'email') AND e.role = ANY (ARRAY['Administrator','Super Admin'])));

-- 6. Finance sees loans only after Admin approval (plus their own / guarantor loans)
DROP POLICY IF EXISTS "Employees view own loans" ON public.loans;
CREATE POLICY "Employees view own loans" ON public.loans FOR SELECT TO authenticated
USING ((employee_email = get_current_user_email()) OR (guarantor_email = get_current_user_email())
  OR (guarantor2_email = get_current_user_email()) OR is_current_user_admin()
  OR (user_has_permission('Finance'::text) AND COALESCE(admin_approved, false) = true));

-- 7. Only administrators change existing supplier details; Procurement can still view and add
DROP POLICY IF EXISTS "Procurement can manage suppliers" ON public.suppliers;
CREATE POLICY "Procurement can add suppliers" ON public.suppliers FOR INSERT TO authenticated
WITH CHECK (user_has_permission('Procurement'::text) OR is_current_user_admin());
CREATE POLICY "Admins can update suppliers" ON public.suppliers FOR UPDATE TO authenticated
USING (is_current_user_admin()) WITH CHECK (is_current_user_admin());

-- 8. Vault status reports whether the PIN was actually verified on the server recently
CREATE OR REPLACE FUNCTION public.vault_pin_status()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.wallet_vault_pins%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NOT_AUTHENTICATED');
  END IF;
  SELECT * INTO v_row FROM public.wallet_vault_pins WHERE user_id = v_uid;
  RETURN jsonb_build_object(
    'ok', true,
    'has_pin', v_row.user_id IS NOT NULL,
    'locked_until', v_row.locked_until,
    'failed_attempts', COALESCE(v_row.failed_attempts, 0),
    'server_unlocked', v_row.last_unlocked_at IS NOT NULL AND v_row.last_unlocked_at > now() - interval '30 minutes'
  );
END;
$function$;
