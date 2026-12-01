-- Rollback-only checks for the shared Admin approval decision.
-- Always ends with an exception, so nothing is saved. The message lists each result.
DO $t$
DECLARE out text := ''; j jsonb;
  A1 constant text := '{"sub":"42f96d36-942d-4d63-8bd3-44f573bb1f37","email":"kelvisfauza@gmail.com","role":"authenticated"}';
  A2 constant text := '{"sub":"13112b82-bfe6-4629-93ee-522b099318a9","email":"musemawyclif@greatpearlcoffee.com","role":"authenticated"}';
  NA constant text := '{"sub":"b8b8e42c-7a38-4f30-961a-d41c5865491d","email":"kamugishabwambale@gmail.com","role":"authenticated"}';
BEGIN
  SET LOCAL session_replication_role = replica; -- skip the wallet-balance trigger for pretend rows only
  INSERT INTO approval_requests(id,department,type,title,description,amount,requestedby,daterequested,priority,status,details) VALUES
   ('00000000-0000-0000-0000-0000000000a1','Finance','Withdrawal Request','t','test',200000,'someone@x.com','2026-12-01','normal','Pending','{}'),
   ('00000000-0000-0000-0000-0000000000a2','Finance','Withdrawal Request','t','test',100000,'kelvisfauza@gmail.com','2026-12-01','normal','Pending','{}'),
   ('00000000-0000-0000-0000-0000000000a3','Finance','Withdrawal Request','t','test',100000,'someone@x.com','2026-12-01','normal','Pending','{}'),
   ('00000000-0000-0000-0000-0000000000a4','Finance','Expense Request','t','test',60000,'someone@x.com','2026-12-01','normal','Pending','{}');
  SET LOCAL session_replication_role = origin;
  PERFORM set_config('request.jwt.claims',A1,true); SET LOCAL ROLE authenticated;
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a2','approve'); out := out||' self='||(j->>'code');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a3','approve',NULL,NULL,'2000-01-01'); out := out||' stale='||(j->>'code');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a3','approve'); out := out||' wd100k='||(j->>'status');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a3','approve'); out := out||' again='||(j->>'code');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a1','approve'); out := out||' wd200k_1='||(j->>'status');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a1','approve'); out := out||' dup='||(j->>'code');
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a4','approve'); out := out||' exp60k_1='||(j->>'status');
  RESET ROLE; PERFORM set_config('request.jwt.claims',A2,true); SET LOCAL ROLE authenticated;
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a1','approve'); out := out||' wd200k_2='||(j->>'status');
  RESET ROLE; PERFORM set_config('request.jwt.claims',NA,true); SET LOCAL ROLE authenticated;
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a2','reject','x'); out := out||' nonadmin='||(j->>'code');
  RESET ROLE; PERFORM set_config('request.jwt.claims',A2,true); SET LOCAL ROLE authenticated;
  j := public.decide_admin_approval('00000000-0000-0000-0000-0000000000a2','reject','bad'); out := out||' reject='||(j->>'status');
  RESET ROLE;
  out := out||' audits='||(SELECT count(*) FROM audit_logs WHERE record_id LIKE '00000000-0000-0000-0000-0000000000a%');
  RAISE EXCEPTION 'RESULTS:%', out;
END $t$;
