REVOKE ALL ON FUNCTION public.finance_switch_on() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_switch_on() TO service_role;