import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const money = (value: unknown) => Number(value || 0).toLocaleString()
const isEmail = (value: unknown) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  const accessDenied = await requireInternalOrAdmin(req, corsHeaders);
  if (accessDenied) return accessDenied;

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const svcHeaders = { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}` }
    const body = await req.json().catch(() => ({}))
    const month = body.month || new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
    const paymentIds: string[] = Array.isArray(body.paymentIds) ? body.paymentIds : []
    const resend = body.resend === true

    let query = supabase
      .from('employee_salary_payments')
      .select('*')
      .eq('status', 'completed')
      .not('finance_ledger_id', 'is', null)
      .order('completed_at', { ascending: false })

    if (paymentIds.length > 0) {
      query = query.in('id', paymentIds)
    } else {
      query = query.eq('payment_month', month).limit(100)
    }

    const { data: payments, error } = await query
    if (error) throw error

    const sent: any[] = []
    const skipped: any[] = []
    const failed: any[] = []

    for (const payment of payments || []) {
      if (!isEmail(payment.employee_email)) {
        skipped.push({ employee: payment.employee_name, reason: 'invalid email', email: payment.employee_email })
        continue
      }

      const baseKey = `salary-paid-${payment.employee_email}-${payment.payment_month || month}-${payment.id}`
      // A resend needs a fresh key, otherwise the mail provider drops it as a duplicate
      const idempotencyKey = resend ? `${baseKey}-r${Date.now()}` : baseKey
      if (sent.length + failed.length > 0) await new Promise((r) => setTimeout(r, 1500))
      let emailAlreadySent = false
      if (!resend) {
        const { data: existing } = await supabase
          .from('sent_emails_log')
          .select('id,status')
          .eq('template_name', 'salary-credited')
          .eq('recipient_email', payment.employee_email)
          .eq('idempotency_key', idempotencyKey)
          .eq('status', 'sent')
          .maybeSingle()

        if (existing && payment.sms_sent) {
          skipped.push({ employee: payment.employee_name, reason: 'already sent', email: payment.employee_email })
          continue
        }
        emailAlreadySent = !!existing
      }

      const grossSalary = Number(payment.gross_salary || payment.salary_amount || 0)
      const nssfEmployee = Number(payment.nssf_employee || 0)
      const paye = Number(payment.paye || 0)
      const advanceDeduction = Number(payment.advance_deduction || 0)
      const timeDeduction = Number(payment.time_deduction || 0)
      const walletCredited = Number(payment.net_salary || 0)
      const totalDeductions = nssfEmployee + paye + advanceDeduction + timeDeduction

      let payslipUrl = ''
      try {
        const { data: slip } = await supabase.functions.invoke('generate-payslip', {
          headers: svcHeaders,
          body: {
            employeeName: payment.employee_name, employeeEmail: payment.employee_email,
            employeeId: payment.employee_id || '', department: payment.department || '',
            month: payment.payment_month || month, grossSalary, advanceDeduction: advanceDeduction + timeDeduction,
            netSalary: walletCredited, paymentMethod: 'Wallet',
            transactionId: payment.transaction_id || `SAL-${payment.id}`,
            processedDate: new Date(payment.completed_at || Date.now()).toLocaleDateString('en-GB', { timeZone: 'Africa/Kampala' }),
            nssfEmployee, nssfEmployer: Number(payment.nssf_employer || 0), paye,
          },
        })
        payslipUrl = slip?.url || ''
      } catch (e) { console.error('payslip generation failed', payment.id, e) }

      let sendResult: any = { ok: true }; let sendError: any = null
      for (let attempt = 0; attempt < 2 && !emailAlreadySent; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 8000 * attempt))
        ;({ data: sendResult, error: sendError } = await supabase.functions.invoke('send-transactional-email', {
        headers: svcHeaders,
        body: {
          templateName: 'salary-credited',
          recipientEmail: payment.employee_email,
          idempotencyKey,
          skipSms: true,
          templateData: {
            employeeName: payment.employee_name,
            month: payment.payment_month || month,
            grossSalary: money(grossSalary),
            advanceDeduction: money(advanceDeduction + timeDeduction),
            loanDeduction: '0',
            netSalary: money(walletCredited),
            walletCredited: money(walletCredited),
            hasDeductions: totalDeductions > 0,
            department: payment.department || '',
            transactionId: payment.transaction_id || payment.disbursement_reference || `SAL-${payment.id}`,
            payslipUrl,
            nssfEmployee: money(nssfEmployee),
            nssfEmployer: money(payment.nssf_employer || 0),
            paye: money(paye),
            totalDeductions: money(totalDeductions),
          },
        },
      }))
        const msg = JSON.stringify(sendResult?.error || '')
        if (!sendError && !/429|rate_limit|High demand/i.test(msg)) break
      }
      // Dedicated salary text, independent of email delivery.
      // Claim the text before sending: the release wakes this sender from the database and from the
      // Finance screen at once, and only the run that wins the claim may text (owner, 24 Dec 2026).
      let smsOk = !!payment.sms_sent
      let mayText = resend
      if (!resend && !smsOk) {
        const { data: claimed } = await supabase.from('employee_salary_payments')
          .update({ sms_sent: true }).eq('id', payment.id).not('sms_sent', 'is', true).select('id')
        mayText = (claimed || []).length > 0
        if (!mayText) smsOk = true
      }
      if (mayText) {
        smsOk = false
        const { data: emp } = await supabase.from('employees').select('phone').ilike('email', payment.employee_email).maybeSingle()
        if (emp?.phone) {
          const msg = `Great Agro Coffee: Your ${payment.payment_month || month} salary of UGX ${money(walletCredited)} has been credited to your wallet.${payslipUrl ? ` Payslip: ${payslipUrl}` : ''}`
          const { data: smsRes, error: smsErr } = await supabase.functions.invoke('send-sms', {
            headers: svcHeaders,
            body: { phone: emp.phone, message: msg, userName: payment.employee_name, recipientEmail: payment.employee_email, messageType: 'tx:salary-credited', idempotency_key: `sms-${baseKey}` },
          })
          smsOk = !smsErr && smsRes?.ok !== false && smsRes?.success !== false
          if (!smsOk) console.error('salary sms failed', payment.id, smsErr?.message || smsRes?.error)
        }
        // Release the claim when nothing went out, so the notice can be sent later.
        if (!smsOk && !resend) await supabase.from('employee_salary_payments').update({ sms_sent: false }).eq('id', payment.id)
      }

      let sendDetail = ''
      if (sendError) { try { sendDetail = await (sendError as any).context?.text?.() } catch { /* ignore */ } }
      if (sendError || sendResult?.ok === false || sendResult?.success === false) {
        failed.push({ employee: payment.employee_name, email: payment.employee_email, sms: smsOk, error: (sendDetail ? `${sendError?.message}: ${sendDetail}` : '') || sendError?.message || sendResult?.error || 'Email was not accepted' })
      } else {
        sent.push({ employee: payment.employee_name, email: payment.employee_email, sms: smsOk })
      }
    }

    return new Response(JSON.stringify({ ok: true, month, checked: payments?.length || 0, sent, skipped, failed }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('send-payroll-payment-emails error:', error)
    return new Response(JSON.stringify({ ok: false, error: String(error) }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})