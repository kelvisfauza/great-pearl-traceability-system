DO $$
DECLARE s jsonb;
BEGIN
 s := public.weekly_performance_source(DATE '2026-11-30');
 IF jsonb_typeof(s->'staff')<>'array' OR jsonb_typeof(s->'days')<>'array' OR jsonb_typeof(s->'tasks')<>'array' THEN RAISE EXCEPTION 'Weekly source validation failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.weekly_performance_deliveries) THEN RAISE EXCEPTION 'Unexpected draft or delivery before review'; END IF;
END $$;
SELECT net.http_post(url := 'https://pudfybkyfedeggmokhco.supabase.co/functions/v1/weekly-performance-report', headers := private_edge.header() || '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"preview","weekStart":"2026-11-30"}'::jsonb, timeout_milliseconds := 120000);