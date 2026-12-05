import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { requireStaff } from '../_shared/internal-auth.ts';
import { mondayOf, kampalaDate, personalReport, type Source } from './report.ts';

// Review-only: this endpoint has no email/SMS provider imports or delivery calls.
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return json({ ok: false, error: 'Use POST' }, 405);
  try {
    const caller = await requireStaff(req, corsHeaders);
    if (caller instanceof Response) return caller;
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return json({ ok: false, error: 'Report service unavailable' });
    const service = createClient(url, key, { auth: { persistSession: false } });
    if (!caller.internal) {
      const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } });
      const { data: admin, error: adminError } = await userClient.rpc('is_current_user_admin');
      const { data: employee, error: employeeError } = await service.from('employees').select('status,disabled').ilike('email', (caller.email ?? '').replace(/[\\%_]/g, '\\$&')).maybeSingle();
      if (adminError || employeeError || admin !== true || employee?.disabled === true || employee?.status?.toLowerCase() !== 'active') return json({ ok: false, error: 'Only active administrators can review weekly staff reports' }, 403);
    }
    let input: unknown;
    try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid report options' }, 400); }
    const parsed = z.object({
      action: z.enum(['preview', 'prepare']).default('preview'),
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v && mondayOf(v) === v).optional(),
    }).strict().safeParse(input);
    if (!parsed.success) return json({ ok: false, error: 'Select a Monday and valid report options' }, 400);
    const weekStart = parsed.data.weekStart ?? mondayOf(kampalaDate(new Date().toISOString()));
    if (weekStart > kampalaDate(new Date().toISOString())) return json({ ok: false, error: 'Future weeks cannot be reviewed' });
    const { data, error } = await service.rpc('weekly_performance_source', { p_week_start: weekStart });
    if (error) throw new Error(`Weekly records unavailable: ${error.message}`);
    const source = data as Source;
    const reports = source.staff.map(staff => personalReport(source, staff));
    if (parsed.data.action === 'prepare') {
      // One durable draft per person/week. Never overwrite an already prepared report.
      const rows = reports.filter(r => r.staff.email).map(report => ({
        week_start: weekStart, recipient_key: report.staff.id, employee_id: report.staff.id,
        recipient_email: report.staff.email, snapshot: report, score: report.score, status: 'draft',
      }));
      if (rows.length) {
        const { error: saveError } = await service.from('weekly_performance_deliveries').upsert(rows, { onConflict: 'week_start,recipient_key', ignoreDuplicates: true });
        if (saveError) throw new Error(`Drafts could not be saved: ${saveError.message}`);
      }
      const { data: drafts, error: readError } = await service.from('weekly_performance_deliveries').select('snapshot,status').eq('week_start', weekStart).order('recipient_key').range(0, 999);
      if (readError) throw new Error(`Saved drafts could not be read: ${readError.message}`);
      return json({ ok: true, weekStart, prepared: true, reports: (drafts ?? []).map(d => d.snapshot), missingEmail: reports.filter(r => !r.staff.email).map(r => r.staff.name), emailsSent: 0, smsSent: 0 });
    }
    return json({ ok: true, weekStart, prepared: false, reports, emailsSent: 0, smsSent: 0 });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'Weekly reports unavailable' });
  }
});