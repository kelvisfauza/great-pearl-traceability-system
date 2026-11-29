REVOKE ALL ON TABLE public.patricia_salary_instalments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.patricia_salary_instalments TO authenticated;
GRANT ALL ON TABLE public.patricia_salary_instalments TO service_role;