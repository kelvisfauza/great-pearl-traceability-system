CREATE SCHEMA IF NOT EXISTS approval_private;
REVOKE ALL ON SCHEMA approval_private FROM PUBLIC;
GRANT USAGE ON SCHEMA approval_private TO authenticated, service_role;
ALTER FUNCTION public.decide_admin_approval(uuid,text,text,text,timestamptz) SET SCHEMA approval_private;
REVOKE ALL ON FUNCTION approval_private.decide_admin_approval(uuid,text,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approval_private.decide_admin_approval(uuid,text,text,text,timestamptz) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.decide_admin_approval(
  p_request_id uuid, p_decision text, p_reason text DEFAULT NULL,
  p_comments text DEFAULT NULL, p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS
$$ SELECT approval_private.decide_admin_approval(p_request_id,p_decision,p_reason,p_comments,p_expected_updated_at); $$;
REVOKE ALL ON FUNCTION public.decide_admin_approval(uuid,text,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_admin_approval(uuid,text,text,text,timestamptz) TO authenticated, service_role;