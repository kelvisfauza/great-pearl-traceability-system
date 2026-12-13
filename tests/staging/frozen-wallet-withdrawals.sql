-- Run only against a fresh disposable staging database, never production.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA archive;
CREATE TABLE public.employees(id uuid,auth_user_id uuid,email text,wallet_frozen boolean,wallet_frozen_reason text);
CREATE TABLE public.approval_requests(id uuid DEFAULT gen_random_uuid(),type text,requestedby text,details jsonb);
CREATE TABLE public.bank_deposit_requests(employee_email text,user_id text);
CREATE TABLE public.instant_withdrawals(user_id text);
CREATE TABLE archive.money_requests(user_id text,requested_by text,request_type text);
CREATE FUNCTION public.get_unified_user_id(input_email text) RETURNS text LANGUAGE sql AS $$ SELECT coalesce((SELECT auth_user_id::text FROM public.employees WHERE email=input_email LIMIT 1),input_email); $$;
INSERT INTO public.employees VALUES ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','frozen@example.test',true,'Administration has disabled withdrawals.'),('33333333-3333-3333-3333-333333333333','44444444-4444-4444-4444-444444444444','open@example.test',false,null);
-- An already-saved request must remain unchanged.
INSERT INTO public.approval_requests(type,requestedby) VALUES ('Withdrawal Request','frozen@example.test');
\ir ../../supabase/migrations/20261213083808_cf80a7c0-d86e-4186-bc4b-23e482a64663.sql
CREATE FUNCTION public.expect_frozen(sql text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE sql;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM NOT LIKE '%Your wallet is frozen.%Reason: Administration has disabled withdrawals.%' THEN RAISE EXCEPTION 'Incorrect restriction: %',SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Frozen withdrawal unexpectedly succeeded: %',sql;
END;
$$;
SELECT public.expect_frozen($q$INSERT INTO public.approval_requests(type,requestedby) VALUES ('Withdrawal Request','FROZEN@EXAMPLE.TEST')$q$);
SELECT public.expect_frozen($q$INSERT INTO public.approval_requests(type,requestedby,details) VALUES ('Other','frozen@example.test','{"request_type":"withdrawal"}')$q$);
SELECT public.expect_frozen($q$INSERT INTO public.bank_deposit_requests(employee_email,user_id) VALUES ('frozen@example.test','22222222-2222-2222-2222-222222222222')$q$);
SELECT public.expect_frozen($q$INSERT INTO public.instant_withdrawals(user_id) VALUES ('22222222-2222-2222-2222-222222222222')$q$);
SELECT public.expect_frozen($q$INSERT INTO archive.money_requests(user_id,request_type) VALUES ('11111111-1111-1111-1111-111111111111','withdrawal')$q$);
INSERT INTO public.approval_requests(type,requestedby) VALUES ('Withdrawal Request','open@example.test'),('Salary Advance','frozen@example.test');
INSERT INTO public.bank_deposit_requests(employee_email,user_id) VALUES ('open@example.test','44444444-4444-4444-4444-444444444444');
INSERT INTO public.instant_withdrawals(user_id) VALUES ('44444444-4444-4444-4444-444444444444');
INSERT INTO archive.money_requests(user_id,request_type) VALUES ('44444444-4444-4444-4444-444444444444','withdrawal'),('22222222-2222-2222-2222-222222222222','advance');
DO $$ BEGIN
  IF (SELECT count(*) FROM public.approval_requests) <> 3 THEN RAISE EXCEPTION 'Existing or unrelated requests changed'; END IF;
  IF (SELECT count(*) FROM public.bank_deposit_requests) <> 1 OR (SELECT count(*) FROM public.instant_withdrawals) <> 1 OR (SELECT count(*) FROM archive.money_requests) <> 2 THEN RAISE EXCEPTION 'Unexpected request counts'; END IF;
END $$;
SELECT 'PASS: frozen requests blocked on all four paths; reason shown; unfrozen, unrelated and existing requests preserved' AS result;
