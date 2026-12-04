import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.5";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { deliveryAccepted } from '../_shared/message-policy.ts';

// One-off notice (4 Dec 2026): email to Muhindo Reagan confirming what his
// Operational Reports access now allows and forbids. Fixed message and fixed
// recipient only — no caller-supplied text or address — so this cannot become
// a general sender.
const RECIPIENT_EMAIL = 'muhindoreagan@greatpearlcoffee.com';
const RECIPIENT_NAME = 'Muhindo Reagan';

const SUBJECT = 'Your Operational Reports Access - Permissions and Restrictions';

const MESSAGE = [
  'Following your request, your Operational Reports access has been updated to support your assigned duties.',
  '',
  'What you can do',
  '- View Store purchase records.',
  '- View Inventory batch records.',
  '- Your existing operational permissions remain unchanged.',
  '',
  'What you cannot do',
  '- Access Finance or the general Reports area.',
  '- View prices, financial values, or Quality reports containing final prices.',
  '- Create, edit, delete, or approve records, or process payments.',
  '- Print, download, share, copy, or extract information from the Operational Reports page.',
  '- Take screenshots, use snipping tools, photograph the screen, or share the information with anyone.',
  '',
  'The page displays your name as a watermark and includes screen-capture deterrence. These records are confidential and must be used only for your assigned work. If you need an official printed or downloaded record, please request it from Admin.',
  '',
  'Please confirm that you understand and will follow these restrictions.',
  '',
  'Kind regards,',
  'Fauza Kelvis',
  'Administration',
  'Great Agro Coffee',
].join('\n');

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const denied = await requireInternalOrAdmin(req, corsHeaders);
  if (denied) return denied;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceKey);

  try {
    // Recipient must still be a saved, active, enabled staff contact.
    const { data: recipient, error: recipientError } = await admin
      .from('employees')
      .select('name, email, status, disabled')
      .ilike('email', RECIPIENT_EMAIL)
      .maybeSingle();
    if (recipientError) return json({ ok: false, error: 'The recipient could not be checked. Nothing was sent.' });
    if (!recipient) return json({ ok: false, error: 'The recipient is not a saved staff contact. Nothing was sent.' });
    if (recipient.disabled === true || String(recipient.status).toLowerCase() !== 'active') {
      return json({ ok: false, error: 'The recipient account is not active. Nothing was sent.' });
    }

    // Duplicate guard: this notice is sent once.
    const { data: already } = await admin
      .from('broadcast_communications')
      .select('id')
      .eq('subject', SUBJECT)
      .limit(1);
    if (already?.length) return json({ ok: false, error: 'This notice has already been sent.' });

    const { data: logRow, error: logError } = await admin
      .from('broadcast_communications')
      .insert({
        audience: 'employees',
        channels: ['email'],
        subject: SUBJECT,
        message: MESSAGE,
        sms_recipients: 0,
        email_recipients: 1,
        status: 'sending',
        created_by_name: 'Fauza Kelvis',
        created_by_email: 'Fauzakusa@greatpearlcoffee.com',
      })
      .select('id')
      .single();

    const logId = logRow?.id;
    if (logError || !logId) return json({ ok: false, error: 'The notice could not be registered. Nothing was sent.' });

    let emailsSent = 0;
    let emailsFailed = 0;

    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
        body: JSON.stringify({
          templateName: 'general-notification',
          recipientEmail: RECIPIENT_EMAIL,
          idempotencyKey: `reagan-access-notice-${logId}`,
          skipSms: true,
          templateData: {
            title: SUBJECT,
            subject: SUBJECT,
            message: MESSAGE,
            recipientName: RECIPIENT_NAME,
          },
        }),
      });
      if (deliveryAccepted(res.ok, await res.json())) emailsSent++; else emailsFailed++;
    } catch {
      emailsFailed++;
    }

    await admin
      .from('broadcast_communications')
      .update({
        emails_sent: emailsSent,
        emails_failed: emailsFailed,
        status: emailsFailed === 0 ? 'sent' : 'failed',
      })
      .eq('id', logId);

    return json({ ok: emailsSent > 0, recipientEmail: RECIPIENT_EMAIL, emailsSent, emailsFailed });
  } catch (error) {
    console.error('broadcast-reagan-access-notice error:', error);
    return json({ ok: false, error: (error as Error).message });
  }
});
