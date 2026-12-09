// Emails the loan team (via the connected Microsoft Outlook account) when a top-up is
// blocked for overdue installments or an installment is deducted at release.
// Figures are always read from the database, never from the caller.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/microsoft_outlook';
const DEFAULT_RECIPIENTS = ['operations@greatpearlcoffee.com'];
const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Body = z.discriminatedUnion('event', [
  z.object({ event: z.literal('topup_blocked'), parent_loan_id: z.string().uuid() }),
  z.object({ event: z.literal('topup_deducted'), loan_id: z.string().uuid() }),
]);
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const ugx = (n: unknown) => 'UGX ' + Math.round(Number(n) || 0).toLocaleString('en-US');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return new Response(JSON.stringify({ ok: false, error: 'Invalid request' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const body = parsed.data;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });

    let subject = '', html = '', key = '';
    if (body.event === 'topup_blocked') {
      const { data: loan } = await db.from('loans').select('id,employee_name,employee_email,loan_amount,remaining_balance').eq('id', body.parent_loan_id).maybeSingle();
      if (!loan) return ok({ ok: false, error: 'Loan not found' });
      if (String(loan.employee_email).toLowerCase() !== String(u.user.email).toLowerCase()) return ok({ ok: false, error: 'Not your loan' });
      const { data: od } = await db.from('loan_repayments').select('installment_number,due_date,amount_due,amount_paid')
        .eq('loan_id', loan.id).in('status', ['pending', 'partial', 'overdue']).lt('due_date', today).order('due_date');
      if (!od?.length) return ok({ ok: true, skipped: 'no overdue installments' });
      key = `topup_blocked:${loan.id}:${today}`;
      const owed = od.reduce((s, r: any) => s + Math.max(0, Number(r.amount_due) - Number(r.amount_paid || 0)), 0);
      subject = `Loan top-up blocked: ${loan.employee_name} has overdue installments`;
      html = `<p>${esc(loan.employee_name)} (${esc(loan.employee_email)}) tried to top up their loan today, and it was refused because of overdue installments.</p>
<p>Loan balance: ${ugx(loan.remaining_balance)}<br>Overdue installments: ${od.length}, totalling ${ugx(owed)}</p>
<ul>${od.map((r: any) => `<li>Installment ${r.installment_number}, due ${esc(r.due_date)}: ${ugx(Number(r.amount_due) - Number(r.amount_paid || 0))}</li>`).join('')}</ul>`;
    } else {
      const { data: loan } = await db.from('loans').select('id,employee_name,employee_email,is_topup,admin_approved,admin_approved_by,original_loan_amount,topup_installment_deduction,topup_rollover_amount,loan_amount,disbursed_amount')
        .eq('id', body.loan_id).maybeSingle();
      if (!loan || !loan.is_topup || !loan.admin_approved || !(Number(loan.topup_installment_deduction) > 0)) return ok({ ok: true, skipped: 'no deduction' });
      key = `topup_deducted:${loan.id}`;
      subject = `Loan top-up released with installment deducted: ${loan.employee_name}`;
      html = `<p>A loan top-up for ${esc(loan.employee_name)} (${esc(loan.employee_email)}) was released by ${esc(loan.admin_approved_by)}. An installment due within 7 days was paid from the top-up money.</p>
<p>Top-up requested: ${ugx(loan.original_loan_amount)}<br>Installment deducted: ${ugx(loan.topup_installment_deduction)}<br>Paid to wallet: ${ugx(loan.disbursed_amount)}<br>Carried over from old loan: ${ugx(loan.topup_rollover_amount)}<br>New loan principal: ${ugx(loan.loan_amount)}</p>`;
    }

    const { data: sent } = await db.from('audit_logs').select('id').eq('action', 'loan_topup_alert').eq('record_id', key).limit(1);
    if (sent?.length) return ok({ ok: true, skipped: 'already sent' });

    const { data: setting } = await db.from('system_settings').select('setting_value').eq('setting_key', 'loan_team_emails').maybeSingle();
    const list = Array.isArray(setting?.setting_value) ? (setting!.setting_value as unknown[]).map(String).filter(e => /.+@.+\..+/.test(e)) : [];
    const recipients = list.length ? list : DEFAULT_RECIPIENTS;

    const lovableKey = Deno.env.get('LOVABLE_API_KEY'); const outlookKey = Deno.env.get('MICROSOFT_OUTLOOK_API_KEY');
    if (!lovableKey || !outlookKey) return ok({ ok: false, error: 'Outlook is not connected' });
    const res = await fetch(`${GATEWAY_URL}/me/sendMail`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': outlookKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { subject, body: { contentType: 'HTML', content: `${html}<p>Great Agro Coffee loans system</p>` },
        toRecipients: recipients.map(address => ({ emailAddress: { address } })) } }),
    });
    if (!res.ok) { const t = await res.text(); console.error(`Outlook send failed [${res.status}]: ${t}`); return ok({ ok: false, error: 'Email could not be sent', status: res.status, details: t }); }
    await db.from('audit_logs').insert({ action: 'loan_topup_alert', table_name: 'loans', record_id: key, record_data: { event: body.event, recipients: recipients.length }, performed_by: u.user.email, department: 'Loans' });
    return ok({ ok: true, sent: recipients.length });
  } catch (e) {
    console.error('loan-topup-alert error', (e as Error).message);
    return ok({ ok: false, error: 'Unexpected error' });
  }
});
