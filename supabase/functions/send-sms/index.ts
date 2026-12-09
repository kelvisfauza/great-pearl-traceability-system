import "../_shared/redact-logs.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadProviderSettings } from "../_shared/provider-settings.ts"
import { isRepeat, REPEAT_WINDOW_HOURS } from "../_shared/message-evaluation.ts"
import { aiCheckMessage } from "../_shared/message-ai-check.ts"
import { compactLegacyPriceSms } from "../_shared/compact-price-sms.ts"
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { prepareBrowserSms } from '../_shared/browser-sms.ts';
import { registeredPhone, deliveryAccepted, employeePhoneBlocked } from '../_shared/message-policy.ts';
import { requireStaff } from '../_shared/internal-auth.ts';

async function sendInfobipSmsFallback(phone: string, message: string, supabase: any, meta: any) {
  try {
    const infobipApiKey = Deno.env.get('INFOBIP_API_KEY');
    if (!infobipApiKey) {
      console.error('INFOBIP_API_KEY not configured for SMS fallback');
      return { success: false };
    }

    const response = await fetch('https://api.infobip.com/sms/2/text/advanced', {
      method: 'POST',
      headers: {
        'Authorization': `App ${infobipApiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        messages: [{
          destinations: [{ to: phone.replace('+', '') }],
          from: "447491163443",
          text: message
        }]
      })
    });

    const responseText = await response.text();
    console.log('Infobip SMS fallback response:', response.status, responseText);

    let result: any = {};
    try { result = JSON.parse(responseText); } catch { result = { raw: responseText }; }

    // Log to sms_logs
    try {
      await supabase.from('sms_logs').insert({
        recipient_phone: phone,
        recipient_name: meta.userName,
        recipient_email: meta.recipientEmail,
        message_content: message,
        message_type: meta.messageType || 'general',
        status: response.ok ? 'sent' : 'failed',
        provider: 'Infobip-SMS-Fallback',
        provider_response: result,
        credits_used: smsSegments(message),
        department: meta.department,
        triggered_by: meta.triggeredBy,
        request_id: meta.requestId,
        failure_reason: response.ok ? null : responseText
      });
    } catch (dbErr) {
      console.error('Failed to log Infobip fallback SMS:', dbErr);
    }

    return { success: response.ok, details: result };
  } catch (err) {
    console.error('Infobip SMS fallback error:', err instanceof Error ? err.message : String(err));
    return { success: false };
  }
}

async function sendBulkSmsPremium(phone: string, message: string, supabase: any, meta: any) {
  try {
    const tokenId = Deno.env.get('BULKSMS_TOKEN_ID');
    const tokenSecret = Deno.env.get('BULKSMS_TOKEN_SECRET');
    if (!tokenId || !tokenSecret) {
      console.error('BulkSMS credentials not configured');
      return { success: false };
    }

    const auth = btoa(`${tokenId}:${tokenSecret}`);
    const response = await fetch('https://api.bulksms.com/v1/messages', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: phone,
        from: Deno.env.get('BULKSMS_SENDER_ID') || 'Great Agro',
        body: message,
        encoding: 'TEXT',
      }),
    });

    const responseText = await response.text();
    console.log('BulkSMS Premium response:', response.status, responseText);

    let result: any = {};
    try { result = JSON.parse(responseText); } catch { result = { raw: responseText }; }

    try {
      await supabase.from('sms_logs').insert({
        recipient_phone: phone,
        recipient_name: meta.userName,
        recipient_email: meta.recipientEmail,
        message_content: message,
        message_type: meta.messageType || 'general',
        status: response.ok ? 'sent' : 'failed',
        provider: 'BulkSMS-Premium',
        provider_response: result,
        credits_used: smsSegments(message),
        department: meta.department,
        triggered_by: meta.triggeredBy,
        request_id: meta.requestId,
        failure_reason: response.ok ? null : responseText,
      });
    } catch (dbErr) {
      console.error('Failed to log BulkSMS Premium:', dbErr);
    }

    return { success: response.ok, details: result };
  } catch (err) {
    console.error('BulkSMS Premium error:', err instanceof Error ? err.message : String(err));
    return { success: false };
  }
}

// Message types that should be routed via BulkSMS Premium first (high-priority)
const PREMIUM_SMS_TYPES = new Set([
  // NOTE: 'loan_reminder' is intentionally excluded — reminders go via YoolaSMS.
  'loan_guarantor_request',
  'loan_repayment',
  'loan_recovery',
  'loan_overdue',
  'loan_default',
  'loan_disbursed',
  'loan_paid_off',
  'loan_approved',
  'loan_approval_details',
  'loan_guarantor_code',
  'loan_guarantor_response',
  'loan',
  'guarantor_recovery',
  'job_application',
  'job_application_received',
  'job_application_shortlisted',
  'job_application_interview',
  'job_application_offer',
  'job_application_rejected',
  'job_application_status',
  'application_status',
  'interview_invite',
  'hr_notification',
  'loyalty_daily_credit',
  'overtime_reward',
  'overtime_award',
  'per_diem_award',
  'per_diem',
  'perdiem',
  'salary_credited',
  'wallet_deposit_credited',
  'payment_receipt',
  'investment_confirmation',
  'termination_notice',
  'bank_deposit_approved',
  // Admin wallet operations (credit / debit / transfer / withdraw) — premium
  // BulkSMS route so users always receive the confirmation.
  'admin_wallet_operation',
  'admin_wallet_operation_failed',
  // Admin approval codes — user requires delivery via BulkSMS.com
  'admin_approval_code',
  // Procurement follow-up reminders to suppliers — BulkSMS.com route
  'procurement_reminder',
  // Service provider / meal-plan notices and payouts — BulkSMS.com route
  'service_provider_invite',
  'service_provider_notice',
  'service_provider_message',
  'service_provider_payment',
  'service_provider_request',
  'provider_notice',
  'provider_message',
  'provider_payment',
  'provider_request',
  'provider_request_approved',
  'provider_request_rejected',
  'meal_plan',
  'meal_plan_request',
  'meal_disbursement',
  'meal_payment',
  // Trainee / intern price broadcasts — BulkSMS.com route
  'price_update_intern',
  'price_correction_intern',
  // Company-wide communications to staff and suppliers — BulkSMS.com route
  'company_broadcast',
  // Replies to companies about their quotations — BulkSMS.com route
  'quotation_reply',
]);


// Verification / OTP codes must NEVER use the BulkSMS Premium route —
// they always go through the standard YoolaSMS → Infobip path.
const NON_PREMIUM_SMS_TYPES = new Set([
  'otp',
  'verification',
  'verification_code',
  'login_code',
  'login_verification',
  'twofa',
  '2fa',
  'withdrawal_otp',
  'withdrawal_verification', // withdrawal codes go through YoolaSMS (owner's choice)
  'email_verification',
  'vault_reset_code',
  // Loan repayment reminders must go through YoolaSMS (not BulkSMS Premium)
  'loan_reminder',
]);

// Normalizes "tx:overtime-reward" / "source:tx:salary-credited" → "overtime_reward"
function normalizeSmsType(t?: string): string {
  return (t || '')
    .toLowerCase()
    .replace(/^source:/, '')
    .replace(/^tx:/, '')
    .replace(/-/g, '_')
    .trim();
}

// ─────────────────────────────────────────────────────────────
// GSM-7 SANITISER — credit saver.
// BulkSMS bills per 160-char GSM-7 segment. A single emoji or an
// em-dash forces the whole body to UCS-2, which drops the segment
// size to 70 chars (so a 200-char note becomes 3 parts) and renders
// as "?" on most handsets. We flatten everything to plain GSM-7 so
// nearly every message fits in ONE segment.
// ─────────────────────────────────────────────────────────────
const GSM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/[\u2018\u2019\u201B\u2032]/g, "'"],
  [/[\u201C\u201D\u201F\u2033]/g, '"'],
  [/[\u2013\u2014\u2015\u2212]/g, '-'],
  [/[\u2026]/g, '...'],
  [/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' '],
  [/[\u2022\u00B7\u25CF\u25AA]/g, '-'],
  [/[\u20A6\u20AC\u00A3\u00A5]/g, ''],
  [/[\u2705\u274C\u26A0\uFE0F]/g, ''],
];

// Characters that survive in the GSM 03.38 default alphabet.
const GSM_ALLOWED = /[^\n\r A-Za-z0-9@$_!"#%&'()*+,\-./:;<=>?\[\]^{|}~\u00A7\u00E4\u00F6\u00FC\u00DF\u00C4\u00D6\u00DC]/g;

function toGsm7(input: string): string {
  let out = (input || '').normalize('NFKD');
  for (const [re, rep] of GSM_REPLACEMENTS) out = out.replace(re, rep);
  out = out.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}]/gu, '');
  out = out.replace(/[\u0300-\u036F]/g, '');       // leftover combining accents
  out = out.replace(GSM_ALLOWED, '');              // anything still non-GSM
  out = out
    .replace(/[ \t]{2,}/g, ' ')                    // collapse runs of spaces
    .replace(/ *\n{3,} */g, '\n\n')                // collapse blank-line runs
    .replace(/^[ \-]+|[ \-]+$/g, '')               // trim stray leading/trailing dashes
    .replace(/\n[ \-]+/g, '\n')
    .replace(/[ \-]+\n/g, '\n')
    .trim();
  return out;
}

function smsSegments(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 160));
}


serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabaseServiceKey = serviceRoleKey || supabaseAnonKey
  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  // Check if this is a queue processing request (no auth needed, uses service role internally)
  let rawBody = ''
  try { rawBody = await req.text() } catch {}
  let parsedBody: any = {}
  try { parsedBody = JSON.parse(rawBody) } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid message request.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  if (rawBody.length > 32_000 || !parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid message request.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  
  if (parsedBody.action === 'process_queue') {
    // Require service-role bearer or dedicated QUEUE_SECRET to prevent abuse
    const authHdr = req.headers.get('Authorization') || ''
    const queueSecret = Deno.env.get('SMS_QUEUE_SECRET') || ''
    const providedToken = authHdr.startsWith('Bearer ') ? authHdr.slice(7) : ''
    const queueAuthorized =
      (providedToken && providedToken === serviceRoleKey) ||
      (queueSecret && providedToken === queueSecret)
    if (!queueAuthorized) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    console.log('Processing SMS queue...')
    try {
      const { data: pendingMessages, error: fetchError } = await supabase
        .from('sms_notification_queue')
        .select('*')
        .eq('status', 'pending')
        .limit(20)

      if (fetchError) {
        console.error('Failed to fetch queue:', fetchError)
        return new Response(JSON.stringify({ error: 'Failed to fetch queue' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      if (!pendingMessages || pendingMessages.length === 0) {
        return new Response(JSON.stringify({ success: true, processed: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      const results = []
      for (const msg of pendingMessages) {
        try {
          const recipient = await registeredPhone(supabase, msg.recipient_phone);
          if (!recipient || typeof msg.message !== 'string' || !msg.message.trim() || msg.message.length > 4000) {
            results.push({ id: msg.id, success: false, skipped: true, error: 'Saved recipient or message is unavailable.' });
            continue;
          }
          // Format phone
          let formattedPhone = msg.recipient_phone.toString().trim()
          if (!formattedPhone.startsWith('+')) {
            if (formattedPhone.startsWith('0')) formattedPhone = '+256' + formattedPhone.substring(1)
            else if (formattedPhone.startsWith('256')) formattedPhone = '+' + formattedPhone
            else formattedPhone = '+256' + formattedPhone
          }

          const apiKey = Deno.env.get('YOOLA_SMS_API_KEY')
          if (!apiKey) { results.push({ id: msg.id, success: false, error: 'No API key' }); continue; }

          // YoolaSMS only accepts local Uganda format (07XXXXXXXX)
          const yoolaPhone = formattedPhone.replace(/^\+256/, '0')
          const queuedMessage = toGsm7(compactLegacyPriceSms(msg.message || ''))
          const smsResponse = await fetch('https://yoolasms.com/api/v1/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: yoolaPhone, message: queuedMessage, api_key: apiKey })
          })

          const queueProviderResult = await smsResponse.json().catch(() => null);
          let success = smsResponse.ok && (queueProviderResult?.status === 'success' || queueProviderResult?.success === true);
          console.log(`Queue SMS to ${formattedPhone}: ${success ? 'sent' : 'failed'} (${smsResponse.status})`)

          await supabase.from('sms_notification_queue').update({
            status: success ? 'sent' : 'failed',
            sent_at: success ? new Date().toISOString() : null,
            error_message: success ? null : `HTTP ${smsResponse.status}`
          }).eq('id', msg.id)

          // If YoolaSMS failed, try Infobip fallback
          if (!success) {
            const infobipResult = await sendInfobipSmsFallback(formattedPhone, queuedMessage, supabase, {
              userName: 'Employee', recipientEmail: msg.recipient_email, messageType: msg.notification_type
            })
            if (infobipResult.success) {
              success = true;
              await supabase.from('sms_notification_queue').update({ status: 'sent', sent_at: new Date().toISOString(), error_message: 'Sent via Infobip fallback' }).eq('id', msg.id)
            }
          }

          results.push({ id: msg.id, success })
        } catch (err) {
          const failure = err instanceof Error ? err.message : String(err);
          console.error(`Failed to process queue item ${msg.id}:`, failure)
          await supabase.from('sms_notification_queue').update({ status: 'failed', error_message: failure }).eq('id', msg.id)
          results.push({ id: msg.id, success: false, error: failure })
        }
      }

      return new Response(JSON.stringify({ success: true, processed: results.length, results }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    } catch (err) {
      const failure = err instanceof Error ? err.message : String(err);
      console.error('Queue processing error:', failure)
      return new Response(JSON.stringify({ error: failure }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
  }

  // --- Authentication check for direct SMS sending ---
  // Scheduled workers authenticate with the same verified private header used
  // elsewhere; secret API keys are not caller JWTs and may omit Authorization.
  let trustedInternal = false;
  if (req.headers.get('x-internal-secret')) {
    const caller = await requireStaff(req, corsHeaders);
    if (caller instanceof Response) return caller;
    trustedInternal = caller.internal;
  }
  const authHeader = req.headers.get('Authorization')
  if (!trustedInternal && !authHeader?.startsWith('Bearer ')) {
    return new Response(
      JSON.stringify({ error: 'Authentication required' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Allow service-role key calls (from other edge functions / cron jobs)
  const token = authHeader?.replace('Bearer ', '') || ''
  const isServiceRole = trustedInternal || token === serviceRoleKey

  let userId = 'system'
  if (!isServiceRole) {
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader || '' } }
    })

    const { data: { user }, error: userError } = await supabaseAuth.auth.getUser()
    if (userError || !user) {
      console.error('Auth validation failed:', userError?.message)
      return new Response(
        JSON.stringify({ error: 'Invalid authentication' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    userId = user.id
    // Only active employees may send texts; self-registered or disabled accounts cannot.
    const staffDb = createClient(supabaseUrl, serviceRoleKey)
    const { data: staff } = await staffDb.from('employees').select('id,name,email,phone,alt_phone,role,permissions,status,disabled').ilike('email', user.email || '').maybeSingle()
    if (!staff || staff.disabled === true || String(staff.status).toLowerCase() !== 'active') {
      return new Response(
        JSON.stringify({ error: 'Only active staff can send messages' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    const [{ data: privileged }, { data: admin }, { data: analyst }, { data: it }] = await Promise.all([
      supabaseAuth.rpc('is_admin_hr_or_finance'), supabaseAuth.rpc('is_current_user_admin'),
      supabaseAuth.rpc('user_has_permission', { permission_name: 'Data Analysis' }),
      supabaseAuth.rpc('user_has_permission', { permission_name: 'IT' }),
    ]);
    try {
      const validated = z.object({
        phone: z.string().max(32), message: z.string().max(4000).optional(),
        messageType: z.string().max(80).optional(), requestId: z.string().uuid().optional(),
        action: z.string().max(40).optional(),
      }).passthrough().parse(parsedBody);
      const prepared = await prepareBrowserSms(staffDb, validated, staff,
        privileged === true || admin === true,
        privileged === true || admin === true || analyst === true,
        admin === true || it === true || staff.role === 'IT' || staff.permissions?.includes('IT Management'));
      Object.assign(parsedBody, prepared);
      delete parsedBody.priority;
    } catch (error) {
      return new Response(JSON.stringify({ ok: false, success: false, error: error instanceof Error ? error.message : 'This message is not authorized.' }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }
  console.log('Authenticated:', isServiceRole ? 'service-role' : userId)

  try {
    const { phone, userName, messageType, triggeredBy, requestId, department, recipientEmail } = parsedBody
    if (isServiceRole && await employeePhoneBlocked(supabase, phone)) {
      return new Response(JSON.stringify({ ok: false, success: false, blocked: true, error: 'Recipient is disabled or unavailable.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    // Flatten to GSM-7 so emoji/em-dash bodies don't silently become
    // 70-char UCS-2 segments (which is what was burning BulkSMS credits).
    const rawMessage: string = parsedBody.message || ''
    const message = toGsm7(compactLegacyPriceSms(rawMessage))

    console.log('📱 SMS request from user:', userId, '| type:', messageType)
    console.log('Received SMS request:', {
      phone,
      userName,
      rawLength: rawMessage.length,
      sanitizedLength: message.length,
      segments: smsSegments(message),
    })


    // SMS GATEKEEPER: Only allow OTP/verification and account creation SMS through
    // All other notifications should use email instead to save SMS credits
    const ALLOWED_SMS_TYPES = [
      'treasury_alert',
      'maintenance_recovery',
      'verification',
      'admin_approval_code',
      'otp',
      'login_code',
      'twofa',
      'account_creation',
      'bypass_sms',
      'loan_reminder',
      'loan_guarantor_request',
      'loan_repayment',
      'loan_recovery',
      'loan_overdue',
      'loan_default',
      'loan_disbursed',
      'loan_paid_off',
      'loan',
      'guarantor_recovery',
      'price_update',
      'price_correction',
      'price_update_intern',
      'price_correction_intern',
      'supplier_price_broadcast',
      'payout_confirmation',
      'loan_advert',
      'service_provider_invite',
      // Wallet money movements — user explicitly wants SMS confirmation
      'deposit',
      'deposit_confirmation',
      'wallet_deposit',
      'withdrawal',
      'withdrawal_confirmation',
      'wallet_withdrawal',
      'transfer_sent',
      'transfer_received',
      'wallet_transfer',
      'wallet_credit',
      'wallet_debit',
      // Admin wallet operations (OTP + confirmations) must always go by SMS
      'admin_wallet_otp',
      'admin_wallet_operation',
      'admin_wallet_operation_failed',

      'money_received',
      'money_sent',
      // Bank deposit withdrawals
      'bank_deposit',
      'bank_deposit_approved',
      'bank_deposit_paid',
      'bank_deposit_rejected',
      // Approved request disbursements (Yo / GosentePay / Cash release)
      'disbursement',
      'disbursement_failed',
      // HR / recruitment notifications — applicants typically have no email on file
      'job_application',
      'job_application_received',
      'job_application_status',
      'job_application_approved',
      'job_application_rejected',
      'interview_invite',
      'hr_notification',
      // Daily operations report readiness alert to admins
      'daily_report',
      // Procurement supplier follow-up reminders
      'procurement_reminder',
      'sampling_order_pickup',
      // Coffee booking messages to suppliers — always by SMS
      'coffee_booking',
      'booking',
      'booking_confirmation',
      'booking_expiry',
      'booking_fulfilled',
      // Loyalty rewards switched back on — confirmation to all staff
      'loyalty_reenabled',
    ]
    
    const lowerType = (messageType || '').toLowerCase()
    // Transactional-email parallel SMS dispatch always uses a "tx:" source prefix.
    // Allow it through so the user gets BOTH email AND SMS, non-blocking.
    const isTxSource = lowerType.startsWith('tx:') || lowerType.startsWith('source:tx:')
    const isBookingMessage = /great agro coffee:\s*booking/i.test(message || '')
    const isAllowedType =
      isTxSource ||
      isBookingMessage ||
      ALLOWED_SMS_TYPES.includes(lowerType) ||
      PREMIUM_SMS_TYPES.has(lowerType) ||
      PREMIUM_SMS_TYPES.has(normalizeSmsType(messageType))
    const isOtpMessage = message && (
      /\bcode\b.*\d{4,6}/i.test(message) || 
      /\d{4,6}.*\bcode\b/i.test(message) ||
      /verification\s*code/i.test(message) ||
      /login\s*code/i.test(message) ||
      /Temporary Password/i.test(message)
    )
    
    if (!isAllowedType && !isOtpMessage) {
      console.log(`🚫 SMS BLOCKED (non-OTP type: ${messageType}). Use email instead. Recipient: ${userName || recipientEmail || phone}`)
      
      // Actually redirect to email when we have a recipient address.
      // Previously this was only LOGGED as redirected_to_email but no email
      // was ever sent — callers assumed the redirect happened.
      let emailSent = false
      // Auto-lookup email by phone when caller didn't provide one
      let resolvedEmail = recipientEmail as string | undefined
      let resolvedName = userName as string | undefined
      if (!resolvedEmail && phone) {
        try {
          const phoneVariants = [phone, phone.replace(/^\+?256/, '0'), phone.replace(/^0/, '+256')]
          const { data: empByPhone } = await supabase
            .from('employees')
            .select('email, name, disabled')
            .in('phone', phoneVariants)
            .limit(1)
            .maybeSingle()
          if ((empByPhone as any)?.email) {
            resolvedEmail = (empByPhone as any).email
            resolvedName = resolvedName || (empByPhone as any).name
            console.log(`🔎 Resolved email by phone ${phone} → ${resolvedEmail}`)
          }
        } catch (lookupErr) {
          console.error('Phone→email lookup failed:', lookupErr)
        }
      }
      if (resolvedEmail) {
        try {
          // Check disabled flag — never email a disabled account.
          const { data: emp } = await supabase
            .from('employees')
            .select('disabled')
            .ilike('email', resolvedEmail)
            .maybeSingle()

          if ((emp as any)?.disabled === true) {
            console.log(`🚫 Skipping email redirect — recipient disabled: ${resolvedEmail}`)
          } else {
            const titleMap: Record<string, string> = {
              salary_approval: 'Salary Approved',
              salary_initialized: 'Salary Initialized',
              approval_request: 'Approval Required',
              field_financing_approval: 'Field Financing Approved',
              bonus_awarded: 'Bonus Awarded',
              withdrawal_enabled: 'Withdrawals Enabled',
              fraud_alert: 'Security Alert',
            }
            const title = titleMap[messageType?.toLowerCase() || ''] || 'Notification from Great Pearl Coffee'

            const { data: emailResult, error: emailErr } = await supabase.functions.invoke('send-transactional-email', {
              body: {
                templateName: 'general-notification',
                recipientEmail: resolvedEmail,
                idempotencyKey: `sms-redirect-${messageType || 'general'}-${resolvedEmail}-${Date.now()}`,
                templateData: {
                  title,
                  message,
                  recipientName: resolvedName || 'Team',
                },
              },
            })
            if (emailErr || !deliveryAccepted(true, emailResult)) {
              console.error('SMS→email redirect failed to invoke send-transactional-email:', emailErr)
            } else {
              emailSent = true
              console.log(`📧 SMS redirected to email for ${resolvedEmail}`)
            }
          }
        } catch (redirectErr) {
          console.error('SMS→email redirect error:', redirectErr)
        }
      } else {
        console.warn(`⚠️ SMS blocked but no recipientEmail provided — nothing was redirected (type: ${messageType})`)
      }

      // Log the outcome
      try {
        await supabase.from('sms_logs').insert({
          recipient_phone: phone,
          recipient_name: resolvedName || userName,
          recipient_email: resolvedEmail,
          message_content: message?.substring(0, 50) + (emailSent ? '... [redirected to email]' : '... [blocked - no email sent]'),
          message_type: messageType || 'general',
          status: emailSent ? 'redirected_to_email' : 'blocked_no_email',
          provider: emailSent ? 'EMAIL_REDIRECT' : 'BLOCKED',
          credits_used: 0,
          department: department,
          triggered_by: triggeredBy,
          request_id: requestId,
        })
      } catch (logErr) {
        console.error('Failed to log blocked SMS:', logErr)
      }
      
      return new Response(
        JSON.stringify({ 
          success: emailSent,
          blocked: true, 
          emailSent,
          reason: emailSent
            ? 'Non-OTP SMS redirected to email.'
            : 'Non-OTP SMS blocked to save credits. No recipientEmail was provided to redirect to.',
          messageType 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    
    console.log(`✅ SMS ALLOWED (type: ${messageType}, isOtp: ${isOtpMessage})`)
    
    if (!phone || !message) {
      console.error('Missing required fields:', { phone: !!phone, message: !!message })
      return new Response(
        JSON.stringify({ error: 'Phone number and message are required' }),
        { 
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Format phone number (ensure it has country code)
    let formattedPhone = phone.toString().trim()
    
    if (!formattedPhone.startsWith('+')) {
      if (formattedPhone.startsWith('0')) {
        formattedPhone = '+256' + formattedPhone.substring(1)
      } else if (formattedPhone.startsWith('256')) {
        formattedPhone = '+' + formattedPhone
      } else {
        formattedPhone = '+256' + formattedPhone
      }
    }
    
    console.log('Formatted phone:', formattedPhone)

    // Validate Uganda MSISDN: +256 followed by 9 digits starting with 7 (mobile)
    const ugMsisdnRegex = /^\+256[7][0-9]{8}$/
    if (!ugMsisdnRegex.test(formattedPhone)) {
      console.warn(`⚠️ Invalid phone number format, skipping SMS: ${formattedPhone}`)
      try {
        await supabase.from('sms_logs').insert({
          recipient_phone: formattedPhone,
          message,
          status: 'failed',
          error_message: 'Invalid phone number format',
          provider: 'validation',
        })
      } catch (_) {}
      return new Response(
        JSON.stringify({ success: false, skipped: true, error: 'Invalid phone number format', phone: formattedPhone }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Admin-configured SMS provider settings
    const smsCfg = (await loadProviderSettings(supabase)).sms

    // 🛡️ DEDUP GUARD: prevent double-sends when a caller invokes both
    // send-transactional-email (which auto-fires SMS in SMS-PRIMARY mode)
    // AND send-sms directly. If the same phone+message was already sent
    // in the last 90 seconds, skip this one.
    try {
      const dedupWindow = Math.max(0, Number(smsCfg.dedup_window_seconds) || 0)
      const sinceIso = new Date(Date.now() - dedupWindow * 1000).toISOString()
      if (dedupWindow === 0) throw new Error('dedup disabled by admin settings')
      const { data: exactDup } = await supabase
        .from('sms_logs')
        .select('id, status, created_at')
        .eq('recipient_phone', formattedPhone)
        .eq('message_content', message)
        .in('status', ['sent', 'redirected_to_email'])
        .gte('created_at', sinceIso)
        .limit(1)
        .maybeSingle()

      // EVENT-LEVEL DEDUP: the same business event often triggers two sends —
      // a detailed one (e.g. "loan_approved") from the caller and a short
      // emoji summary ("tx:loan-approval-details") auto-fired by
      // send-transactional-email. Both cost credits, so keep the first only.
      // OTP/verification codes are exempt: repeats there are intentional.
      const eventKey = normalizeSmsType(messageType)
      const OTP_EXEMPT = new Set([
        'verification', 'login_verification', 'withdrawal_verification',
        'admin_wallet_otp', 'admin_approval_code', 'qr_access_otp',
      ])
      // Signature of the *facts* in a message (amounts, balances, references).
      // Two sends of the same event repeat the same numbers; two genuinely
      // different operations (debit then credit) never do — so a number
      // mismatch means this is NEW information and must always go out.
      const factSignature = (txt?: string | null) =>
        (txt || '').replace(/[^0-9]/g, '')

      let eventDup: any = null
      if (!exactDup?.id && eventKey && !OTP_EXEMPT.has(eventKey)) {
        const { data } = await supabase
          .from('sms_logs')
          .select('id, status, created_at, message_type, message_content')
          .eq('recipient_phone', formattedPhone)
          .in('status', ['sent', 'redirected_to_email'])
          .gte('created_at', sinceIso)
          .or(`message_type.eq.${eventKey},message_type.eq.tx:${eventKey.replace(/_/g, '-')},message_type.eq.${messageType}`)
          .order('created_at', { ascending: false })
          .limit(5)
        const mySig = factSignature(message)
        eventDup = (data || []).find((row: any) => factSignature(row.message_content) === mySig) || null
      }

      const recentDup = exactDup?.id ? exactDup : eventDup
      if (recentDup?.id) {
        console.log(`🔁 Duplicate SMS suppressed for ${formattedPhone} (matches log ${recentDup.id} sent at ${recentDup.created_at})`)

        try {
          await supabase.from('sms_logs').insert({
            recipient_phone: formattedPhone,
            recipient_name: userName,
            recipient_email: recipientEmail,
            message_content: (message || '').substring(0, 60) + ' [duplicate-suppressed]',
            message_type: messageType || 'general',
            status: 'duplicate_suppressed',
            provider: 'DEDUP',
            credits_used: 0,
            department,
            triggered_by: triggeredBy,
            request_id: requestId,
          })
        } catch (logErr) {
          console.error('Failed to log duplicate suppression:', logErr)
        }
        return new Response(
          JSON.stringify({
            success: true,
            deduplicated: true,
            reason: `Identical SMS was already sent within the last ${dedupWindow} seconds.`,
            matchedLogId: recentDup.id,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    } catch (dedupErr) {
      console.error('Dedup check failed (continuing to send):', dedupErr)
    }

    // MESSAGE CHECKER: block the same wording to the same phone within REPEAT_WINDOW_HOURS
    // (codes exempt), then let the AI review the message in the background (flag only).
    let recentTexts: string[] = []
    try {
      const { data: recent, error: recentErr } = await supabase
        .from('sms_logs')
        .select('message_content, created_at')
        .eq('recipient_phone', formattedPhone)
        .in('status', ['sent', 'redirected_to_email'])
        .gte('created_at', new Date(Date.now() - 72 * 3600 * 1000).toISOString())
        .order('created_at', { ascending: false })
        .limit(30)
      if (recentErr) throw recentErr
      recentTexts = (recent || []).map((r: any) => r.message_content || '')
      const windowStart = Date.now() - REPEAT_WINDOW_HOURS * 3600 * 1000
      const inWindow = (recent || []).filter((r: any) => Date.parse(r.created_at) >= windowStart)
      if (isRepeat(message, messageType, inWindow)) {
        await supabase.from('sms_logs').insert({
          recipient_phone: formattedPhone, recipient_name: userName, recipient_email: recipientEmail,
          message_content: (message || '').substring(0, 60) + ' [repeat-blocked]',
          message_type: messageType || 'general', status: 'duplicate_suppressed', provider: 'MESSAGE_CHECKER',
          credits_used: 0, department, triggered_by: triggeredBy, request_id: requestId,
        })
        await supabase.from('sms_evaluations').insert({
          recipient_phone: formattedPhone, message_type: messageType || 'general', message_preview: (message || '').substring(0, 160),
          route: 'none', rule_decision: 'blocked_repeat', rule_reason: `Same message already sent within ${REPEAT_WINDOW_HOURS} hours`, ai_status: 'skipped',
        })
        return new Response(JSON.stringify({ success: true, deduplicated: true, reason: `Same message already sent within ${REPEAT_WINDOW_HOURS} hours.` }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }
    } catch (checkErr) {
      console.error('Message checker could not read recent messages (continuing):', (checkErr as Error).message)
    }

    const callerPriority = (parsedBody.priority || '').toString().toLowerCase();
    const isNonPremium =
      NON_PREMIUM_SMS_TYPES.has((messageType || '').toLowerCase()) ||
      NON_PREMIUM_SMS_TYPES.has(normalizeSmsType(messageType));
    const isPremium = !isNonPremium && (
      callerPriority === 'premium' ||
      PREMIUM_SMS_TYPES.has((messageType || '').toLowerCase()) ||
      PREMIUM_SMS_TYPES.has(normalizeSmsType(messageType))
    );
    const usePremiumRoute = isPremium && smsCfg.bulksms_premium !== false;

    // AI review (flag only, never blocks). Skipped for codes so they are not sent to the AI.
    try {
      const { isRepeatExempt } = await import("../_shared/message-evaluation.ts")
      const route = usePremiumRoute ? 'bulksms' : 'yoola'
      const { data: evalRow } = await supabase.from('sms_evaluations').insert({
        recipient_phone: formattedPhone, message_type: messageType || 'general', message_preview: (message || '').substring(0, 160),
        route, rule_decision: 'sent', ai_status: isRepeatExempt(messageType) ? 'skipped' : 'pending',
      }).select('id').single()
      if (evalRow?.id && !isRepeatExempt(messageType)) {
        const job = aiCheckMessage(supabase, evalRow.id, { message, type: messageType || 'general', route, recent: recentTexts })
        const rt = (globalThis as any).EdgeRuntime
        if (rt?.waitUntil) rt.waitUntil(job); else job.catch(() => {})
      }
    } catch (evalErr) {
      console.error('Message check record failed (continuing):', (evalErr as Error).message)
    }

    // 🟢 WHATSAPP MIRROR (opt-in): only when WHATSAPP_MIRROR_ENABLED=true, and
    // never for OTP / verification / bulk price-update traffic — those would be
    // duplicate deliveries and double-counted credits.
    const mirrorEnabled = (Deno.env.get('WHATSAPP_MIRROR_ENABLED') || '').toLowerCase() === 'true'
    const NO_MIRROR_TYPES = new Set([
      'verification', 'login_verification', 'withdrawal_verification',
      'admin_wallet_otp', 'admin_approval_code', 'qr_access_otp', 'otp',
      'price_update',
    ])
    if (mirrorEnabled && !NO_MIRROR_TYPES.has(String(messageType || '').toLowerCase())) {
    try {
      const waMirror = fetch(`${supabaseUrl}/functions/v1/send-whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${supabaseServiceKey}`,
        },
        body: JSON.stringify({
          phone: formattedPhone,
          message,
          userName,
          messageType: messageType || 'general',
          department,
          recipientEmail,
          requestId,
          triggeredBy: triggeredBy || userId,
        }),
      }).then(async (r) => {
        const t = await r.text();
        console.log(`WhatsApp mirror for ${formattedPhone}: ${r.ok ? 'sent' : 'failed'} (${r.status}) ${t.substring(0, 200)}`);
      }).catch((e) => console.error('WhatsApp mirror error:', (e as Error).message));

      const edgeRt = (globalThis as any).EdgeRuntime;
      if (edgeRt?.waitUntil) edgeRt.waitUntil(waMirror);
      else await waMirror;
    } catch (waErr) {
      console.error('WhatsApp mirror setup failed:', (waErr as Error).message);
    }
    }


    // PREMIUM ROUTE: try BulkSMS Premium first, fall back to YoolaSMS/Infobip below if it fails
    if (usePremiumRoute) {
      console.log(`💎 Premium routing for type=${messageType}`);
      const bulkResult = await sendBulkSmsPremium(formattedPhone, message, supabase, {
        userName, recipientEmail, messageType, department, triggeredBy: triggeredBy || userId, requestId,
      });
      if (bulkResult.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'SMS sent via BulkSMS Premium',
            phone: formattedPhone,
            provider: 'BulkSMS-Premium',
            details: bulkResult.details,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      console.warn('⚠️ BulkSMS Premium failed, falling back to YoolaSMS');
    }

    // Admin can disable YoolaSMS entirely — route straight to Infobip
    if (smsCfg.yoola_enabled === false) {
      const infobipOnly = await sendInfobipSmsFallback(formattedPhone, message, supabase, {
        userName, recipientEmail, messageType, department, triggeredBy: triggeredBy || userId, requestId
      });
      return new Response(
        JSON.stringify({
          success: infobipOnly.success,
          message: infobipOnly.success ? 'SMS sent via Infobip (YoolaSMS disabled)' : 'SMS failed (YoolaSMS disabled, Infobip failed)',
          phone: formattedPhone,
          provider: 'Infobip-SMS',
          details: infobipOnly.details,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const apiKey = Deno.env.get('YOOLA_SMS_API_KEY')
    if (!apiKey) {
      console.error('YOOLA_SMS_API_KEY not configured')
      return new Response(
        JSON.stringify({ error: 'SMS service not configured' }),
        { 
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Send SMS using YoolaSMS API with retry logic
    const maxRetries = 3;
    let lastErrorMessage = 'All providers failed';
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`Sending SMS via YoolaSMS API... (attempt ${attempt}/${maxRetries})`);
        
        const postData = JSON.stringify({
          // YoolaSMS rejects +256 (treats it as international) — send local 07XXXXXXXX
          phone: formattedPhone.replace(/^\+256/, '0'),
          message: message,
          api_key: apiKey
        });

        const smsResponse = await fetch('https://yoolasms.com/api/v1/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: postData
        });

        console.log('YoolaSMS response status:', smsResponse.status);

        if (smsResponse.ok) {
          let smsResult;
          try {
            const responseText = await smsResponse.text();
            console.log('YoolaSMS raw response:', responseText);
            
            if (responseText.trim()) {
              smsResult = JSON.parse(responseText);
            } else {
              smsResult = { 
                message: 'SMS sent successfully (empty response)', 
                status: 'success',
                code: 200,
                recipients: 1,
                credits_used: 1 
              };
            }
          } catch (jsonError) {
            console.warn('Failed to parse YoolaSMS response as JSON:', jsonError);
            smsResult = { 
              message: 'SMS sent successfully (unparseable response)', 
              status: 'success',
              code: 200,
              recipients: 1,
              credits_used: 1 
            };
          }
          
          console.log('SMS sent successfully via YoolaSMS:', smsResult);

          // Log successful SMS to database
          try {
            const logResult = await supabase.from('sms_logs').insert({
              recipient_phone: formattedPhone,
              recipient_name: userName,
              recipient_email: recipientEmail,
              message_content: message,
              message_type: messageType || 'general',
              status: 'sent',
              provider: 'YoolaSMS',
              provider_response: smsResult,
              credits_used: smsResult.credits_used || 1,
              department: department,
              triggered_by: triggeredBy || userId,
              request_id: requestId
            });
            
            if (logResult.error) {
              console.error('Database logging error:', logResult.error);
            }
          } catch (dbError) {
            console.error('Failed to log SMS to database:', dbError);
          }

          // Create in-app notification for the recipient
          try {
            if (recipientEmail) {
              const { data: targetEmp } = await supabase
                .from('employees')
                .select('id, department')
                .eq('email', recipientEmail)
                .eq('status', 'Active')
                .maybeSingle();

              if (targetEmp) {
                const notifTitle = messageType === 'monthly_allowance' ? 'Allowance Credited'
                  : messageType === 'salary' ? 'Salary Credited'
                  : messageType === 'bonus' ? 'Bonus Received'
                  : messageType === 'withdrawal' ? 'Withdrawal Update'
                  : messageType === 'loan' ? 'Loan Update'
                  : 'System Message';

                await supabase.from('notifications').insert({
                  type: 'system',
                  title: notifTitle,
                  message: message,
                  priority: 'medium',
                  target_user_id: targetEmp.id,
                  target_department: targetEmp.department,
                  is_read: false
                });
                console.log('In-app notification created for', recipientEmail);
              }
            }
          } catch (notifErr) {
            console.error('Failed to create in-app notification:', notifErr);
          }

          // WhatsApp removed - now handled separately via send-whatsapp function

          return new Response(
            JSON.stringify({ 
              success: true, 
              message: 'SMS sent successfully',
              phone: formattedPhone,
              provider: 'YoolaSMS',
              details: smsResult
            }),
            { 
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            }
          );
        } else {
          const errorText = await smsResponse.text();
          console.error('YoolaSMS API error:', errorText);

          // Provider rate limit (429): back off and retry within this invocation
          let rateLimited = smsResponse.status === 429;
          let retryAfter = 0;
          try {
            const parsed = JSON.parse(errorText);
            if (parsed?.status === 'rate_limit' || parsed?.code === 429) rateLimited = true;
            retryAfter = Number(parsed?.retry_after_seconds) || 0;
          } catch (_) { /* not JSON */ }

          if (rateLimited && attempt < maxRetries) {
            const waitMs = Math.min((retryAfter || attempt * 3) * 1000, 8000);
            console.log(`Rate limited by YoolaSMS, waiting ${waitMs}ms before retry ${attempt + 1}/${maxRetries}`);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }

          // Fallback to Infobip SMS (admin-toggleable)
          const infobipResult = smsCfg.infobip_fallback === false
            ? { success: false, details: 'Infobip fallback disabled by admin settings' }
            : await (async () => {
                console.log('Attempting Infobip SMS fallback...');
                return await sendInfobipSmsFallback(formattedPhone, message, supabase, {
                  userName, recipientEmail, messageType, department, triggeredBy: triggeredBy || userId, requestId
                });
              })();
          
          if (infobipResult.success) {
            return new Response(
              JSON.stringify({ 
                success: true, 
                message: 'SMS sent via fallback (Infobip)',
                phone: formattedPhone,
                provider: 'Infobip-SMS',
                details: infobipResult.details,
                fallback: true
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
          
          // Both providers failed
          try {
            await supabase.from('sms_logs').insert({
              recipient_phone: formattedPhone,
              recipient_name: userName,
              recipient_email: recipientEmail,
              message_content: message,
              message_type: messageType || 'general',
              status: 'failed',
              provider: 'YoolaSMS',
              failure_reason: `YoolaSMS: ${errorText} | Infobip fallback also failed`,
              department: department,
              triggered_by: triggeredBy || userId,
              request_id: requestId
            });
          } catch (dbError) {
            console.error('Failed to log failed SMS:', dbError);
          }
          
          // Business failure — return 200 so callers don't crash; the
          // retry-failed-sms cron picks up the 'failed' sms_logs row.
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              queued_for_retry: true,
              rate_limited: rateLimited,
              error: rateLimited
                ? 'SMS provider rate limit reached — message queued for automatic retry'
                : 'Failed to send SMS via both providers',
              details: errorText,
              phone: formattedPhone
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

      } catch (error) {
        console.error(`YoolaSMS request failed (attempt ${attempt}/${maxRetries}):`, (error as Error).message);
        lastErrorMessage = error instanceof Error ? error.message : String(error);
        
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }
    }
    
    // All YoolaSMS retries failed - try Infobip SMS fallback
    console.error('All YoolaSMS retry attempts failed:', lastErrorMessage);
    console.log('Attempting Infobip SMS fallback...');
    
    const infobipResult = await sendInfobipSmsFallback(formattedPhone, message, supabase, {
      userName, recipientEmail, messageType, department, triggeredBy: triggeredBy || userId, requestId
    });
    
    if (infobipResult.success) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'SMS sent via fallback (Infobip)',
          phone: formattedPhone,
          provider: 'Infobip-SMS',
          details: infobipResult.details,
          fallback: true
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Final fallback: BulkSMS Premium (only try here if not already tried as premium)
    if (!isPremium) {
      console.log('Attempting BulkSMS Premium as final fallback...');
      const bulkResult = await sendBulkSmsPremium(formattedPhone, message, supabase, {
        userName, recipientEmail, messageType, department, triggeredBy: triggeredBy || userId, requestId,
      });
      if (bulkResult.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'SMS sent via final fallback (BulkSMS Premium)',
            phone: formattedPhone,
            provider: 'BulkSMS-Premium',
            details: bulkResult.details,
            fallback: true,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    return new Response(
      JSON.stringify({ 
        ok: false,
        success: false,
        queued_for_retry: true,
        error: 'SMS failed via all providers (YoolaSMS, Infobip, BulkSMS)',
        details: lastErrorMessage,
        phone: formattedPhone
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in send-sms function:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})
