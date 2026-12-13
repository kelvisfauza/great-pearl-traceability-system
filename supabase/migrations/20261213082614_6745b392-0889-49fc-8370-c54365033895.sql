DROP POLICY per_diem_admin_review_read ON public.per_diem_requests;
DROP POLICY per_diem_request_read ON public.per_diem_requests;
DROP POLICY per_diem_finance_award_read ON public.per_diem_requests;
CREATE POLICY per_diem_request_read ON public.per_diem_requests FOR SELECT TO authenticated USING (
(created_by=auth.uid() OR public.can_manage_employees())
OR (public.is_active_staff() AND (public.has_role(auth.uid(),'Administrator'::public.app_role) OR public.has_role(auth.uid(),'Super Admin'::public.app_role)))
OR (public.is_active_staff() AND public.can_process_finance() AND status='pending' AND printed_at IS NOT NULL AND approved_at IS NOT NULL AND approved_by IS NOT NULL)
);