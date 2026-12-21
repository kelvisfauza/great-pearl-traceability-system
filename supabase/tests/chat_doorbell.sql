\set ON_ERROR_STOP on
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
CREATE SCHEMA realtime;
CREATE TABLE realtime.messages(id bigserial, topic text, event text, private boolean);
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql AS $$ SELECT ''::text $$;
CREATE FUNCTION realtime.send(payload jsonb, event text, topic text, private boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF current_setting('practice.break', true) = 'on' THEN RAISE EXCEPTION 'realtime is down'; END IF;
INSERT INTO realtime.messages(topic,event,private) VALUES (topic,event,private); END $$;
CREATE TABLE public.device_tokens(id uuid);
CREATE TABLE public.conversation_participants(conversation_id uuid, user_id uuid);
CREATE TABLE public.messages(id uuid primary key default gen_random_uuid(), conversation_id uuid, sender_id uuid, read_at timestamptz, delivered_at timestamptz);
CREATE TABLE public.call_sessions(id uuid primary key default gen_random_uuid(), caller_id uuid, callee_id uuid, status text);
CREATE TABLE public.group_call_participants(call_id uuid, user_id uuid, status text);
-- Practice run on a throwaway database: stubs for the realtime schema, then the migration itself.
\i supabase/migrations/20261221153318_4fd73a69-85bd-49e8-8cad-07e2bdc42746.sql
\set a '''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'''
\set b '''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'''
\set c '''cccccccc-cccc-4ccc-8ccc-cccccccccccc'''
\set k '''11111111-1111-4111-8111-111111111111'''
INSERT INTO conversation_participants VALUES (:k,:a),(:k,:b);
CREATE FUNCTION pg_temp.expect(_what text, _got text, _want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF _got IS DISTINCT FROM _want THEN RAISE EXCEPTION 'FAIL %: got % want %', _what, _got, _want; END IF; RAISE NOTICE 'ok %', _what; END $$;
CREATE FUNCTION pg_temp.rung() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(string_agg(left(topic,6)||substr(topic,6,1)||'/'||event||'/'||private, ',' ORDER BY topic, event),'') FROM realtime.messages $$;
-- 1 a new message rings both people once each, privately, with no data
INSERT INTO messages(conversation_id, sender_id) VALUES (:k,:a),(:k,:a);
SELECT pg_temp.expect('two messages in one save ring each person once', (SELECT count(*)::text FROM realtime.messages), '2');
SELECT pg_temp.expect('rings are private and named', pg_temp.rung(), 'user:aa/messages_changed/true,user:bb/messages_changed/true');
TRUNCATE realtime.messages;
-- 2 marking delivered rings nobody; reading rings the sender only
UPDATE messages SET delivered_at = now();
SELECT pg_temp.expect('delivered marks ring nobody', (SELECT count(*)::text FROM realtime.messages), '0');
UPDATE messages SET read_at = now();
SELECT pg_temp.expect('reading rings only the sender, once', pg_temp.rung(), 'user:aa/messages_changed/true');
TRUNCATE realtime.messages;
UPDATE messages SET read_at = now();
SELECT pg_temp.expect('reading again rings nobody', (SELECT count(*)::text FROM realtime.messages), '0');
-- 3 calls ring caller and callee, nobody else
INSERT INTO call_sessions(caller_id, callee_id, status) VALUES (:a,:b,'ringing');
SELECT pg_temp.expect('a new call rings both', pg_temp.rung(), 'user:aa/call_sessions_changed/true,user:bb/call_sessions_changed/true');
TRUNCATE realtime.messages;
UPDATE call_sessions SET status='active';
SELECT pg_temp.expect('an answered call rings both', (SELECT count(*)::text FROM realtime.messages), '2');
TRUNCATE realtime.messages;
-- 4 group calls ring everyone in that call
INSERT INTO group_call_participants VALUES (:k,:a,'joined'),(:k,:b,'ringing'),(:k,:c,'ringing');
SELECT pg_temp.expect('a group call rings each invited person once', (SELECT count(*)::text FROM realtime.messages), '3');
TRUNCATE realtime.messages;
UPDATE group_call_participants SET status='joined' WHERE user_id=:b;
SELECT pg_temp.expect('someone joining rings all three', (SELECT count(*)::text FROM realtime.messages), '3');
TRUNCATE realtime.messages;
-- 5 a broken doorbell never stops a message or a call from saving
SET practice.break = 'on';
INSERT INTO messages(conversation_id, sender_id) VALUES (:k,:b);
INSERT INTO call_sessions(caller_id, callee_id, status) VALUES (:b,:a,'ringing');
UPDATE messages SET read_at = NULL; UPDATE messages SET read_at = now();
INSERT INTO group_call_participants VALUES (:k,:a,'ringing');
SELECT pg_temp.expect('saves go through with the doorbell broken', (SELECT count(*)::text FROM messages)||'/'||(SELECT count(*)::text FROM call_sessions), '3/2');
RESET practice.break;
-- 6 staff cannot ring doorbells themselves
SELECT pg_temp.expect('staff cannot call ring_doorbell', has_function_privilege('authenticated','public.ring_doorbell(uuid[],text)','execute')::text, 'false');
SELECT pg_temp.expect('policy exists', (SELECT count(*)::text FROM pg_policies WHERE schemaname='realtime' AND policyname='phone_doorbell_own_topic'), '1');
