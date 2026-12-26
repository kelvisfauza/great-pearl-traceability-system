CREATE OR REPLACE FUNCTION public.server_edge_headers()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$ SELECT private_edge.header() $$;

REVOKE ALL ON FUNCTION public.server_edge_headers() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.server_edge_headers() FROM anon;
REVOKE ALL ON FUNCTION public.server_edge_headers() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.server_edge_headers() TO service_role;