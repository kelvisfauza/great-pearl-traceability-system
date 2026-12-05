CREATE POLICY "Service manages weekly reports" ON public.weekly_performance_deliveries FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX weekly_performance_employee_idx ON public.weekly_performance_deliveries(employee_id);
ALTER TABLE public.weekly_performance_deliveries ALTER COLUMN status SET DEFAULT 'draft';
GRANT SELECT ON public.weekly_performance_deliveries TO authenticated;
CREATE POLICY "Admins review weekly reports" ON public.weekly_performance_deliveries FOR SELECT TO authenticated USING (public.is_current_user_admin());