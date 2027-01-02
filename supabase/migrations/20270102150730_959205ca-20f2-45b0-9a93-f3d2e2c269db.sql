DROP POLICY IF EXISTS "Users delete their own notifications" ON public.notifications;
CREATE POLICY "Users delete their own notifications" ON public.notifications
  FOR DELETE TO authenticated
  USING (
    target_user_id = auth.uid()
    OR target_user_id IN (SELECT e.id FROM public.employees e WHERE e.auth_user_id = auth.uid())
  );