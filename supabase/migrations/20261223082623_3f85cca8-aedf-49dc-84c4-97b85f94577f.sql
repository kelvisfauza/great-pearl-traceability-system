-- Staff "own record" rules were reading the protected sign-in user list, which signed-in staff may not read,
-- so every read or save through them failed with "permission denied for table users".
-- They now take the signed-in person's email from their own session instead. Who may see what is unchanged.

DROP POLICY IF EXISTS "users see own eligibility" ON public.overdraft_eligibility;
CREATE POLICY "users see own eligibility" ON public.overdraft_eligibility
  FOR SELECT TO authenticated
  USING (
    lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR has_role(auth.uid(), 'Administrator'::app_role)
    OR has_role(auth.uid(), 'Super Admin'::app_role)
  );

DROP POLICY IF EXISTS "Users can view their own overdraft applications" ON public.overdraft_applications;
CREATE POLICY "Users can view their own overdraft applications" ON public.overdraft_applications
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR has_role(auth.uid(), 'Administrator'::app_role)
    OR has_role(auth.uid(), 'Super Admin'::app_role)
  );

DROP POLICY IF EXISTS "Users can submit their own overdraft application" ON public.overdraft_applications;
CREATE POLICY "Users can submit their own overdraft application" ON public.overdraft_applications
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Admins or self view birthday rewards" ON public.birthday_rewards;
CREATE POLICY "Admins or self view birthday rewards" ON public.birthday_rewards
  FOR SELECT TO authenticated
  USING (
    is_current_user_admin_by_role()
    OR lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "All staff can view active employee of the month" ON public.employee_of_the_month;
CREATE POLICY "All staff can view active employee of the month" ON public.employee_of_the_month
  FOR SELECT TO authenticated
  USING (
    is_active = true
    OR is_current_user_admin_by_role()
    OR lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Users insert own evaluations" ON public.loan_evaluations;
CREATE POLICY "Users insert own evaluations" ON public.loan_evaluations
  FOR INSERT TO authenticated
  WITH CHECK (
    lower(employee_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    OR has_role(auth.uid(), 'Administrator'::app_role)
    OR has_role(auth.uid(), 'Super Admin'::app_role)
  );

DROP POLICY IF EXISTS "Users can view their own SMS notifications" ON public.sms_notification_queue;
CREATE POLICY "Users can view their own SMS notifications" ON public.sms_notification_queue
  FOR SELECT TO authenticated
  USING (lower(recipient_email) = lower(COALESCE(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "Users can view own security questions" ON public.user_security_questions;
CREATE POLICY "Users can view own security questions" ON public.user_security_questions
  FOR SELECT TO authenticated
  USING (
    user_id = (auth.uid())::text
    OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Users can insert own security questions" ON public.user_security_questions;
CREATE POLICY "Users can insert own security questions" ON public.user_security_questions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (auth.uid())::text
    OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Users can update own security questions" ON public.user_security_questions;
CREATE POLICY "Users can update own security questions" ON public.user_security_questions
  FOR UPDATE TO authenticated
  USING (
    user_id = (auth.uid())::text
    OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    user_id = (auth.uid())::text
    OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );