DO $$
DECLARE v_before text[];
BEGIN
  SELECT permissions INTO v_before FROM public.employees WHERE lower(email) = 'muhindoreagan@greatpearlcoffee.com';
  IF v_before IS NULL OR NOT ('Operational Reports' = ANY(v_before)) THEN
    UPDATE public.employees
      SET permissions = array_append(coalesce(permissions, '{}'::text[]), 'Operational Reports')
      WHERE lower(email) = 'muhindoreagan@greatpearlcoffee.com';
    UPDATE public.employee_role_locks
      SET permissions = array_append(coalesce(permissions, '{}'::text[]), 'Operational Reports'), updated_at = now()
      WHERE lower(email) = 'muhindoreagan@greatpearlcoffee.com' AND NOT ('Operational Reports' = ANY(coalesce(permissions,'{}'::text[])));
    INSERT INTO public.audit_logs(action, table_name, record_id, record_data, reason, performed_by, department)
      VALUES ('permission_granted', 'employees', 'muhindoreagan@greatpearlcoffee.com',
        jsonb_build_object('added', 'Operational Reports', 'previous', to_jsonb(v_before)),
        'Approved by Fauza: view, save and print Store, Inventory and Quality reports only',
        'Fauzakusa@greatpearlcoffee.com', 'Administration');
  END IF;
END $$;