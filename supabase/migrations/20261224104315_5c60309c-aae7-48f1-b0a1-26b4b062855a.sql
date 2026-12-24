CREATE POLICY "View-only sign-in can read coffee records"
ON public.coffee_records
FOR SELECT
TO authenticated
USING (
  (SELECT auth.jwt() -> 'app_metadata' ->> 'view_only') = 'true'
  AND (SELECT public.is_active_staff())
);

CREATE POLICY "View-only sign-in can read quality assessments"
ON public.quality_assessments
FOR SELECT
TO authenticated
USING (
  (SELECT auth.jwt() -> 'app_metadata' ->> 'view_only') = 'true'
  AND (SELECT public.is_active_staff())
);