import { mealRecheckAllowed, returnMealForCorrection } from "../_shared/meal-correction-rules.ts";
import { readAutomationControls } from "../_shared/automation-controls.ts";
import { receiptLink } from "../_shared/receipt-token.ts";
import { requireFinanceCaller } from "../_shared/finance-access.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { treasuryReserve, treasuryRelease } from "../_shared/treasury.ts";
import { yoPayout, normalizePhone } from "../_shared/yo-payments.ts";
import { mealPaymentAllowed } from "../_shared/meal-payment-rules.ts";
import { evaluateMealAutoApproval, kampalaDay } from "../_shared/meal-auto-approval.ts";
import { gosenteWithdrawFee } from "../_shared/gosentepay-fees.ts";
import { gosenteWithdraw, isGosenteSuccess } from "../_shared/gosentepay.ts";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";
import {
  SIGNATURE_DENIS,
  SIGNATURE_FAUZA,
  SIGNATURE_WYCLIFF,
  STAMP,
  type ReceiptImageAsset,
} from "../_shared/receipt-marks.ts";

const formatUGX = (n: number) => `UGX ${Number(n || 0).toLocaleString("en-UG")}`;
const formatDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString("en-UG", {
    day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
};

const buildReceiptRef = () => {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `RCP-${stamp}-${rand}`;
};

interface ServerReceiptInput {
  reference: string;
  paidToName: string;
  paidToPhone: string;
  paidToEmail?: string;
  description: string;
  invoiceNumber?: string;
  amount: number;
  charges: number;
  total: number;
  paymentMethod: string;
  transactionId: string;
  processedBy: string;
  /** Approver who released the payment — signs the receipt */
  approvedBy?: string;
  approvedByEmail?: string;
  approvedByTitle?: string;
  paidOn?: string;
}

const resolveReceiptSigner = (email?: string, name?: string): {
  name: string;
  title: string;
  signature?: ReceiptImageAsset;
} => {
  const normalizedEmail = (email || "").trim().toLowerCase();
  const normalizedName = (name || "").trim().toLowerCase();

  if (normalizedEmail === "bwambaledenis@greatpearlcoffee.com" || normalizedName.includes("denis")) {
    return { name: "Bwambale Denis", title: "Trader", signature: SIGNATURE_DENIS };
  }
  if (normalizedEmail === "musemawyclif@greatpearlcoffee.com" || normalizedName.includes("wyclif")) {
    return { name: "Musema Wyclif", title: "Assistant Trader & Field Officer", signature: SIGNATURE_WYCLIFF };
  }
  if (
    normalizedEmail === "fauzakusa@greatpearlcoffee.com" ||
    normalizedEmail === "kelvifauza@gmail.com" ||
    normalizedName.includes("fauza")
  ) {
    return { name: "Fauza Kusa", title: "Managing Director", signature: SIGNATURE_FAUZA };
  }

  return {
    name: name || "Authorised Approver",
    title: "Approving Officer",
  };
};

const generateReceiptPdfBytes = (data: ServerReceiptInput): Uint8Array => {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;

  // Watermark
  doc.saveGraphicsState();
  // @ts-ignore
  doc.setGState(new (doc as any).GState({ opacity: 0.08 }));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(140);
  doc.setTextColor(0, 0, 0);
  doc.text("PAID", pageW / 2, pageH / 2 + 40, { align: "center", angle: 25 });
  doc.restoreGraphicsState();

  // Header band
  doc.setFillColor(0, 0, 0);
  doc.rect(0, 0, pageW, 90, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("GREAT AGRO COFFEE", margin, 38);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("A Member of YEDA Coffee Company Limited", margin, 54);
  doc.setFontSize(8.5);
  doc.text("P.O Box 431420, Kasese, Uganda  •  +256 393 001 626 / +256 393 101 103  •  finance@greatpearlcoffee.com", margin, 68);

  // Title
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PAYMENT RECEIPT", margin, 125);

  // Meta box
  const metaX = pageW - margin - 200;
  const metaY = 105;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.6);
  doc.roundedRect(metaX, metaY, 200, 60, 4, 4, "S");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.setFont("helvetica", "bold");
  doc.text("RECEIPT NO.", metaX + 10, metaY + 14);
  doc.text("DATE", metaX + 10, metaY + 36);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(11);
  doc.text(data.reference, metaX + 10, metaY + 26);
  doc.setFontSize(9.5);
  const paidOn = data.paidOn || new Date().toISOString();
  doc.text(formatDate(paidOn), metaX + 10, metaY + 50);

  // Status pill
  doc.setFillColor(235, 235, 235);
  doc.roundedRect(margin, 135, 70, 20, 10, 10, "F");
  doc.roundedRect(margin, 135, 70, 20, 10, 10, "S");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("PAID", margin + 35, 149, { align: "center" });

  // Payee
  let y = 195;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text("RECEIVED FROM (PAID TO)", margin, y);
  y += 14;
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(13);
  doc.text(data.paidToName || "—", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  doc.text(`Phone: ${data.paidToPhone || "—"}`, margin, y);
  if (data.paidToEmail) {
    y += 12;
    doc.text(`Email: ${data.paidToEmail}`, margin, y);
  }

  // Description
  y += 26;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text("PAYMENT DESCRIPTION", margin, y);
  y += 14;
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const descLines = doc.splitTextToSize(data.description || "—", pageW - margin * 2);
  doc.text(descLines, margin, y);
  y += descLines.length * 14 + 4;
  if (data.invoiceNumber) {
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text(`Reference Invoice: ${data.invoiceNumber}`, margin, y);
    y += 14;
  }

  // Amount table
  y += 14;
  const tableW = pageW - margin * 2;
  const rowH = 26;
  const rows: [string, string][] = [["Amount", formatUGX(data.amount)]];
  if (data.charges > 0) rows.push(["Mobile Money / Withdrawal Charges", formatUGX(data.charges)]);

  doc.setFillColor(0, 0, 0);
  doc.rect(margin, y, tableW, rowH, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("DESCRIPTION", margin + 12, y + 17);
  doc.text("AMOUNT (UGX)", margin + tableW - 12, y + 17, { align: "right" });
  y += rowH;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(20, 20, 20);
  rows.forEach((r, i) => {
    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 247);
      doc.rect(margin, y, tableW, rowH, "F");
    }
    doc.text(r[0], margin + 12, y + 17);
    doc.text(r[1], margin + tableW - 12, y + 17, { align: "right" });
    y += rowH;
  });

  doc.setFillColor(0, 0, 0);
  doc.rect(margin, y, tableW, rowH + 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("TOTAL PAID", margin + 12, y + 19);
  doc.text(formatUGX(data.total), margin + tableW - 12, y + 19, { align: "right" });
  y += rowH + 18;

  // Payment details
  doc.setTextColor(120, 120, 120);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.text("PAYMENT METHOD", margin, y);
  doc.text("TRANSACTION REFERENCE", margin + 220, y);
  doc.text("PROCESSED BY", pageW - margin - 130, y);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(10);
  doc.text(data.paymentMethod, margin, y);
  doc.setFontSize(9);
  const txLines = doc.splitTextToSize(data.transactionId || "—", 180);
  doc.text(txLines, margin + 220, y);
  doc.setFontSize(10);
  const procLines = doc.splitTextToSize(data.processedBy || "—", 130);
  doc.text(procLines, pageW - margin - 130, y);

  // Authorisation
  const sigBoxY = pageH - 165;
  const signer = resolveReceiptSigner(data.approvedByEmail, data.approvedBy || data.processedBy);
  doc.setDrawColor(230, 230, 230);
  doc.setLineWidth(0.4);
  doc.line(margin, sigBoxY - 8, pageW - margin, sigBoxY - 8);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text("AUTHORIZED BY", margin, sigBoxY + 2);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, sigBoxY + 6, 230, 68, "F");

  if (signer.signature) {
    const maxW = 210;
    const maxH = 66;
    const scale = Math.min(maxW / signer.signature.width, maxH / signer.signature.height);
    const drawW = signer.signature.width * scale;
    const drawH = signer.signature.height * scale;
    doc.addImage(
      signer.signature.dataUrl,
      "PNG",
      margin + 4,
      sigBoxY + 8 + (maxH - drawH),
      drawW,
      drawH,
    );
  }

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.6);
  doc.line(margin, sigBoxY + 76, margin + 230, sigBoxY + 76);
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(signer.name, margin, sigBoxY + 88);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text(
    `${data.approvedByTitle || signer.title} • Signed ${formatDate(paidOn)}`,
    margin,
    sigBoxY + 98,
  );

  const stampMaxW = 150;
  const stampMaxH = 92;
  const stampScale = Math.min(stampMaxW / STAMP.width, stampMaxH / STAMP.height);
  const stampW = STAMP.width * stampScale;
  const stampH = STAMP.height * stampScale;
  const stampX = margin + 250;
  const stampY = sigBoxY + 4;
  doc.addImage(STAMP.dataUrl, "PNG", stampX, stampY, stampW, stampH);

  const stamped = new Date(paidOn);
  const stampDate = `${String(stamped.getDate()).padStart(2, "0")} ${stamped
    .toLocaleString("en-GB", { month: "short" })
    .toUpperCase()} ${stamped.getFullYear()}`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(Math.max(7, stampH * 0.115));
  doc.setTextColor(200, 30, 30);
  doc.text(stampDate, stampX + stampW * 0.483, stampY + stampH * 0.53, { align: "center" });

  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(80, 80, 80);
  const validLines = doc.splitTextToSize(
    `Verify authenticity by quoting ref ${data.reference} to finance@greatpearlcoffee.com.`,
    220,
  );
  doc.text(validLines, pageW - margin - 220, sigBoxY + 88);

  // Footer
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1);
  doc.line(margin, pageH - 50, pageW - margin, pageH - 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 110);
  doc.text(
    "GREAT AGRO COFFEE  •  P.O Box 431420, Kasese, Uganda  •  +256 393 001 626 / +256 393 101 103  •  www.greatpearlcoffee.com",
    pageW / 2, pageH - 35, { align: "center" },
  );
  doc.text("Thank you for doing business with us.", pageW / 2, pageH - 22, { align: "center" });

  return new Uint8Array(doc.output("arraybuffer"));
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const caller = await requireFinanceCaller(req, corsHeaders);
    if (caller instanceof Response) return caller;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const { submissionId, action, rejectionReason, withdrawCharge, amountOverride, paymentMode: rawMode } = body;
    let paymentMode: 'cash' | 'momo' | 'gosente' =
      rawMode === 'cash' ? 'cash' : rawMode === 'gosente' ? 'gosente' : 'momo';

    const resendKey = Deno.env.get("RECEIPT_RESEND_KEY") || "";
    const trustedResend =
      action === "resend_receipt" &&
      !!resendKey &&
      (req.headers.get("x-resend-key") || body.resendKey) === resendKey;

    const reviewer = caller.user || (caller.internal && action === "meal_recheck"
      ? { id: null, email: "System automatic checks" } : null);
    if (action === "meal_recheck" && !caller.internal) {
      return new Response(JSON.stringify({ ok: false, error: "Trusted automatic recheck required" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!reviewer && !trustedResend) {
      return new Response(JSON.stringify({ ok: false, error: "Not authenticated" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    // 🔁 Resend / regenerate an existing receipt PDF (adds signature + stamp)
    if (action === "resend_receipt") {
      const reference = String(body.reference || "").trim();
      if (!reference) {
        return new Response(JSON.stringify({ ok: false, error: "Missing reference" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: rec } = await supabase
        .from("generated_receipts")
        .select("*")
        .eq("reference", reference)
        .maybeSingle();
      if (!rec) {
        return new Response(JSON.stringify({ ok: false, error: "Receipt not found" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const pdfBytes = generateReceiptPdfBytes({
        reference: rec.reference,
        paidToName: rec.recipient_name,
        paidToPhone: rec.recipient_phone || "",
        paidToEmail: rec.recipient_email || undefined,
        description: rec.description || "",
        invoiceNumber: (rec.metadata as any)?.invoice_number || undefined,
        amount: Number(rec.amount || 0),
        charges: Number(rec.charges || 0),
        total: Number(rec.total || 0),
        paymentMethod: rec.payment_method || "",
        transactionId: rec.transaction_id || "",
        processedBy: rec.processed_by || "",
        approvedBy: rec.processed_by || "",
        approvedByEmail: body.approvedByEmail || undefined,
        paidOn: rec.created_at,
      });

      const path = rec.storage_path as string;
      const { error: upErr } = await supabase.storage
        .from(rec.storage_bucket || "payment-receipts")
        .upload(path, pdfBytes, { contentType: "application/pdf", upsert: true, cacheControl: "3600" });
      if (upErr) {
        return new Response(JSON.stringify({ ok: false, error: upErr.message }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: signed } = await supabase.storage
        .from(rec.storage_bucket || "payment-receipts")
        .createSignedUrl(path, 60 * 60 * 24 * 365);

      let emailed = false;
      if (rec.recipient_email) {
        await supabase.functions.invoke("send-transactional-email", {
          body: {
            templateName: "payment-receipt",
            recipientEmail: rec.recipient_email,
            idempotencyKey: `receipt-resend-${rec.reference}-${Date.now()}`,
            templateData: {
              recipientName: rec.recipient_name,
              reference: rec.reference,
              description: rec.description,
              amount: `UGX ${Number(rec.amount || 0).toLocaleString()}`,
              charges: Number(rec.charges || 0) > 0 ? `UGX ${Number(rec.charges).toLocaleString()}` : undefined,
              total: `UGX ${Number(rec.total || 0).toLocaleString()}`,
              paymentMethod: rec.payment_method,
              transactionId: rec.transaction_id,
              processedBy: rec.processed_by,
              approvedBy: rec.processed_by,
              pdfUrl: signed?.signedUrl,
            },
          },
        });
        emailed = true;
      }

      return new Response(
        JSON.stringify({ ok: true, reference: rec.reference, emailed, pdfUrl: signed?.signedUrl }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 📋 Finance: list submissions awaiting finance release
    if (!reviewer) return new Response(JSON.stringify({ ok: false, error: "Please sign in again." }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    if (action === "finance_list") {
      const { data: rows, error: listError } = await supabase
        .from("provider_submission_requests")
        .select("*")
        .eq("status", "awaiting_finance")
        .order("created_at", { ascending: false });
      if (listError) throw new Error("Could not load provider payments. Please try again.");
      return new Response(JSON.stringify({ ok: true, submissions: rows || [] }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 📜 Finance: recent history of all provider / meal-plan / per-diem
    // submissions (any status) so Finance can track outcomes after approval.
    if (action === "finance_history") {
      const { data: rows, error: historyError } = await supabase
        .from("provider_submission_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (historyError) throw new Error("Could not load payment history. Please try again.");
      return new Response(JSON.stringify({ ok: true, submissions: rows || [] }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!submissionId || !["approve", "reject", "send_to_finance", "finance_release", "meal_recheck"].includes(action)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid request" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let isFinanceRelease = action === "finance_release";
    let autoApproved = false;


    const { data: submission, error: subErr } = await supabase
      .from("provider_submission_requests")
      .select("*")
      .eq("id", submissionId)
      .maybeSingle();

    if (subErr || !submission) {
      return new Response(JSON.stringify({ ok: false, error: "Submission not found" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (submission.request_type === "meal_plan" && submission.status === "awaiting_finance" &&
      ["finance_release", "reject"].includes(action) && body.revision !== submission.meal_revision) {
      return new Response(JSON.stringify({ ok: false, error: "Procurement changed this plan. Refresh Finance before making a decision." }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (action === "meal_recheck" && (!Number.isInteger(body.revision) || !mealRecheckAllowed(submission, body.revision))) {
      return new Response(JSON.stringify({ ok: false, error: "Meal plan changed or payment started" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (action !== "meal_recheck" && submission.status !== "pending") {
      // Finance release / reject operates on rows the admin already approved.
      if ((isFinanceRelease || action === "reject") && submission.status === "awaiting_finance") {
        // allowed — fall through, unless already part-paid
        const { data: pp } = await supabase.from("partial_payments").select("paid_amount, balance")
          .eq("source_type", "provider").eq("source_id", submissionId).maybeSingle();
        if (pp && Number(pp.paid_amount) > 0) {
          return new Response(JSON.stringify({ ok: false, error: `UGX ${Number(pp.paid_amount).toLocaleString()} was already part-paid. Use "Pay balance" to pay the remaining UGX ${Number(pp.balance).toLocaleString()}.` }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      } else {
      // Allow retry if a previous attempt got stuck in `processing` for >90s
      // (payout call crashed before it could reset the row). Everything else
      // (paid / rejected) is terminal.
      const stale =
        submission.status === "processing" &&
        submission.updated_at &&
        Date.now() - new Date(submission.updated_at).getTime() > 90_000;
      if (!stale) {
        return new Response(
          JSON.stringify({ ok: false, error: `Already ${submission.status}` }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.warn(`[process-provider-submission] Recovering stale processing row ${submissionId}`);
      }
    }

    if ((action === 'approve' || isFinanceRelease) && !mealPaymentAllowed(submission.requested_payment_method, paymentMode)) {
      return new Response(JSON.stringify({ ok: false, error: 'Payment must match the cash or mobile-money choice on the paper meal form' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Finance may type or change the number before paying (owner's decision, 26 Dec 2026). A paper meal form's
    // recorded number stays as it is. The change is saved on the request and recorded with their name.
    if (isFinanceRelease && paymentMode !== 'cash' && body.payPhone) {
      const typedPhone = normalizePhone(String(body.payPhone));
      if (!/^256\d{9}$/.test(String(typedPhone || ''))) {
        return new Response(JSON.stringify({ ok: false, error: 'Enter a valid mobile money number' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (typedPhone !== normalizePhone(submission.phone)) {
        if (submission.requested_payment_method) {
          return new Response(JSON.stringify({ ok: false, error: 'This paper meal form is paid to the number recorded on it' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const { error: numberError } = await supabase.from("provider_submission_requests").update({ phone: typedPhone }).eq("id", submissionId).eq("status", "awaiting_finance");
        if (numberError) {
          return new Response(JSON.stringify({ ok: false, error: 'The new payment number could not be saved; nothing was sent' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        await supabase.from("audit_logs").insert({
          action: "PAYMENT_NUMBER_CHANGED", table_name: "provider_submission_requests", record_id: submissionId, performed_by: reviewer.email, department: "Finance",
          reason: `Payment number changed from ${submission.phone || "none"} to ${typedPhone} at release`, record_data: { from: submission.phone || null, to: typedPhone },
        } as any).then(() => {}, () => {});
        submission.phone = typedPhone;
      }
    }

    // 🔒 ATOMIC CLAIM — prevent double-send when admin double-clicks or two
    // approvals race. Only the first caller flips 'pending' -> 'processing';
    // any concurrent call gets 0 rows and exits without triggering a payout.
    if (action === "approve" || isFinanceRelease) {
      const fromStatuses = isFinanceRelease ? ["awaiting_finance"] : ["pending", "processing"];
      const { data: claimed, error: claimErr } = await supabase
        .from("provider_submission_requests")
        .update({ status: "processing", ...(isFinanceRelease ? { finance_released_by_name: reviewer.email } : {}) })
        .eq("id", submissionId)
        .in("status", fromStatuses)
        .eq("meal_revision", submission.meal_revision ?? 0)
        .select("id")
        .maybeSingle();
      if (claimErr || !claimed) {
        return new Response(
          JSON.stringify({ ok: false, error: "Request is already being processed by another approval. Please refresh." }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Get reviewer name
    const { data: emp } = await supabase
      .from("employees")
      .select("name, role, permissions")
      .eq("email", reviewer.email)
      .maybeSingle();
    let reviewerName = emp?.name || reviewer.email || "Admin";

    // 🏦 ADMIN APPROVE → SEND TO FINANCE (no money moves here)
    if (action === "send_to_finance" || action === "meal_recheck") {
      const amt = amountOverride !== undefined && amountOverride !== null && Number(amountOverride) > 0
        ? Number(amountOverride)
        : Number(submission.amount);
      const approvedAmount = action === "meal_recheck" ? Number(submission.admin_approved_amount) : amt;
      const chg = action === "meal_recheck" ? Number(submission.admin_approved_charge || 0) : Number(withdrawCharge || 0);
      if (!Number.isFinite(amt) || amt < 500) {
        return new Response(JSON.stringify({ ok: false, error: "Amount must be at least 500 UGX" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (action === "send_to_finance") {
      const { data: claimed } = await supabase
        .from("provider_submission_requests")
        .update({
          status: "awaiting_finance",
          admin_approved_amount: amt,
          admin_approved_charge: chg,
          admin_approved_by_name: reviewerName,
          reviewed_by: reviewer.id,
          reviewed_by_name: reviewerName,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", submissionId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (!claimed) {
        return new Response(
          JSON.stringify({ ok: false, error: "Request is already being processed. Please refresh." }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      try {
        await supabase.functions.invoke("send-sms", {
          body: {
            phone: normalizePhone(submission.phone),
            message: `Dear ${submission.provider_name}, your request to Great Agro Coffee for UGX ${amt.toLocaleString()} (${submission.description}) has been APPROVED by Admin (${reviewerName}) and is now awaiting Finance to release the funds.`,
            userName: submission.provider_name,
            messageType: "payout_confirmation",
            recipientEmail: submission.email || undefined,
            department: "Admin",
            triggeredBy: reviewer.id,
          },
        });
      } catch (e) {
        console.error("send_to_finance SMS error:", e);
      }
      if (submission.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "payment-receipt",
              recipientEmail: submission.email,
              idempotencyKey: `provider-submission-admin-approval-${submissionId}`,
              templateData: {
                recipientName: submission.provider_name,
                reference: submissionId.slice(-8).toUpperCase(),
                description: `APPROVED by Admin — ${submission.description}. The request is now awaiting Finance to release the funds; you will receive a confirmation once the money is sent.`,
                invoiceNumber: submission.invoice_number || undefined,
                amount: `UGX ${amt.toLocaleString()}`,
                charges: chg > 0 ? `UGX ${chg.toLocaleString()}` : undefined,
                total: `UGX ${(amt + chg).toLocaleString()}`,
                paymentMethod: "Awaiting Finance release",
                transactionId: submissionId,
                processedBy: reviewerName,
                approvedBy: reviewerName,
              },
            },
          });
        } catch (e) {
          console.error("send_to_finance email error:", e);
        }
      }
      }
      // 🤖 AUTOMATIC FINANCE APPROVAL — meal plans only, once per company per day.
      let autoNote: string | null = null;
      if (submission.request_type === "meal_plan") {
        try {
          if (action === "meal_recheck" && !submission.reviewed_by) throw new Error("Saved Admin approval identity is missing");
          const today = kampalaDay(new Date());
          const [{ data: todayRow, error: dayError }, { data: bal, error: balanceError }, { data: recent, error: historyError }, { data: partial, error: partialError }] = await Promise.all([
            supabase.from("provider_submission_requests").select("id").eq("auto_approval_day", today).maybeSingle(),
            supabase.from("gosentepay_balance").select("balance").limit(1).maybeSingle(),
            supabase.from("provider_submission_requests").select("admin_approved_amount, amount, description")
              .eq("request_type", "meal_plan").eq("status", "paid").order("created_at", { ascending: false }).limit(20),
            supabase.from("partial_payments").select("id").eq("source_type", "provider").eq("source_id", submissionId).maybeSingle(),
          ]);
          if (dayError || balanceError || historyError || partialError) throw new Error("Automatic-check data unavailable");
          const total = approvedAmount + chg;
          const controls = await readAutomationControls(supabase);
          const decision = partial ? { ok: false, reasons: ["Finance has started a part-payment workflow"] } : !controls.mealAuto ? { ok: false, reasons: ["Automatic approval is turned off in Settings"] } : evaluateMealAutoApproval({
            requestType: submission.request_type,
            amount: total,
            description: submission.description || "",
            requestedPaymentMethod: submission.requested_payment_method,
            autoApprovedToday: !!todayRow && todayRow.id !== submissionId,
            payoutBalance: Number((bal as any)?.balance || 0),
            payoutFee: gosenteWithdrawFee(total),
            recentPaidAmounts: (recent || []).map((r: any) => Number(r.admin_approved_amount || r.amount || 0)),
            recentDescriptions: (recent || []).map((r: any) => String(r.description || "")),
            limit: controls.mealLimit, usualMultiplier: controls.mealUsualMultiplier,
          });
          if (decision.ok) {
            const { data: autoClaim, error: autoErr } = await supabase.from("provider_submission_requests")
              .update({ status: "processing", meal_correction_pending: false, finance_released_by_name: `System auto-approval (Admin: ${submission.admin_approved_by_name || reviewerName})`, auto_approval_day: today, auto_approval_note: "Approved automatically by the system" })
              .eq("id", submissionId).eq("status", "awaiting_finance").eq("meal_revision", submission.meal_revision ?? 0)
              .select("id").maybeSingle();
            if (autoClaim && !autoErr) {
              autoApproved = true;
              isFinanceRelease = true;
              paymentMode = "gosente";
              (submission as any).admin_approved_amount = approvedAmount;
              (submission as any).admin_approved_charge = chg;
              (submission as any).status = "processing";
              reviewerName = `System auto-approval (Admin: ${submission.admin_approved_by_name || reviewerName})`;
            } else {
              autoNote = "Left for Finance: a meal plan was already approved automatically today";
            }
          } else {
            autoNote = `Left for Finance: ${decision.reasons.join("; ")}`;
          }
        } catch (e) {
          console.error("auto-approval check error:", e);
          autoNote = "Left for Finance: automatic checks could not run";
        }
        if (autoNote) {
          const returned = await returnMealForCorrection(supabase, submission, autoNote);
          if (!returned.ok) console.warn("Meal correction handoff skipped: plan changed or Finance started payment");
          else if (!returned.notified) autoNote += "; Procurement email not confirmed — see decision trail";
        }
      }
      if (!autoApproved) {
        return new Response(
          JSON.stringify({ ok: true, status: "awaiting_finance", message: autoNote ? `Admin approval retained — Procurement correction requested; Finance can still release. ${autoNote}` : "Approved — sent to Finance to release the funds" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 🏦 FINANCE RELEASE — only Finance role may release the money
    if (isFinanceRelease && !autoApproved) {
      const perms = JSON.stringify((emp as any)?.permissions || "");
      const isFinance =
        ((emp as any)?.role || "").toLowerCase() === "finance" ||
        perms.includes("Finance:approve") ||
        perms.includes("Finance:process");
      if (!isFinance) {
        return new Response(JSON.stringify({ ok: false, error: "Only Finance can release funds" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    if (action === "reject") {
      const byFinance = submission.status === "awaiting_finance";
      const { data: rejUpd } = await supabase
        .from("provider_submission_requests")
        .update({
          status: "rejected",
          rejection_reason: (byFinance ? "[Finance] " : "") + (rejectionReason || "Rejected"),
          reviewed_by: reviewer.id,
          reviewed_by_name: reviewerName,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", submissionId)
        .eq("status", submission.status)
        .eq("meal_revision", submission.meal_revision ?? 0)
        .select("id");
      if (!rejUpd?.length) {
        return new Response(JSON.stringify({ ok: false, error: "Already processed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await supabase.from("audit_logs").insert({
        action: byFinance ? "FINANCE_REJECT_PROVIDER" : "ADMIN_REJECT_PROVIDER",
        table_name: "provider_submission_requests", record_id: submissionId,
        performed_by: reviewerName, reason: rejectionReason || null,
        record_data: { amount: submission.amount, provider: submission.provider_name, type: submission.request_type },
      } as any).then(() => {}, () => {});
      if (submission.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "general-notification",
              recipientEmail: submission.email,
              idempotencyKey: `provider-reject-${submissionId}`,
              templateData: {
                title: "Payment request not approved",
                message: `Dear ${submission.provider_name}, your request of UGX ${Number(submission.amount).toLocaleString()} was not approved${byFinance ? " by Finance" : ""}. Reason: ${rejectionReason || "Not specified"}. No money has been paid. Great Agro Coffee.`,
              },
            },
          });
        } catch (_) { /* non-blocking */ }
      }

      return new Response(JSON.stringify({ ok: true, status: "rejected" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // APPROVE: insert into target table & trigger Yo payout
    const cleanPhone = normalizePhone(submission.phone);
    const originalAmount = Number(submission.amount);
    const overridden =
      amountOverride !== undefined &&
      amountOverride !== null &&
      Number(amountOverride) > 0 &&
      Number(amountOverride) !== originalAmount;
    let numAmount = overridden ? Number(amountOverride) : originalAmount;
    let numCharge = Number(withdrawCharge || 0);
    if (isFinanceRelease) {
      // Finance releases exactly what the admin approved.
      numAmount = Number((submission as any).admin_approved_amount) || numAmount;
      numCharge = Number((submission as any).admin_approved_charge) || 0;
    }
    const totalAmount = numAmount + numCharge;

    if (!Number.isFinite(numAmount) || numAmount < 500) {
      return new Response(
        JSON.stringify({ ok: false, error: "Amount must be at least 500 UGX" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const targetTable =
      submission.request_type === "meal_plan"
        ? "meal_disbursements"
        : submission.request_type === "support_staff_per_diem"
          ? "support_staff_per_diem"
          : "service_provider_payments";

    const baseRow: Record<string, unknown> = {
      receiver_phone: cleanPhone,
      receiver_name: submission.provider_name,
      amount: numAmount,
      withdraw_charge: numCharge,
      total_amount: totalAmount,
      yo_status: "pending",
      initiated_by: reviewer.id ?? submission.reviewed_by,
      initiated_by_name: overridden
        ? `${reviewerName} (self-submitted, amount adjusted from ${originalAmount.toLocaleString()})`
        : `${reviewerName} (self-submitted)`,
    };
    if (targetTable === "service_provider_payments") {
      baseRow.service_description = submission.description;
      baseRow.notes = submission.invoice_number
        ? `Invoice: ${submission.invoice_number}`
        : null;
    } else if (targetTable === "support_staff_per_diem") {
      baseRow.description = submission.description;
      baseRow.national_id = (submission as any).national_id || null;
      baseRow.payment_method = "mobile_money";
      baseRow.notes = submission.invoice_number
        ? `Ref: ${submission.invoice_number}`
        : null;
    } else {
      baseRow.description = submission.description;
    }

    // 🔁 RETRY-AWARE: if a previous attempt for this submission failed, reuse the
    // existing payout row instead of creating a duplicate. The submission stays
    // 'pending' on failure (see below) so admin can re-click Approve & Pay.
    let record: any = null;
    if ((submission as any).payout_record_id && (submission as any).payout_status === "failed") {
      const { data: existing } = await supabase
        .from(targetTable)
        .select("*")
        .eq("id", (submission as any).payout_record_id)
        .maybeSingle();
      if (existing) {
        const { data: updated, error: updErr } = await supabase
          .from(targetTable)
          .update({
            ...baseRow,
            yo_status: "pending",
            yo_reference: null,
            yo_raw_response: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .select()
          .single();
        if (!updErr) record = updated;
      }
    }

    if (!record) {
      const { data: inserted, error: insertErr } = await supabase
        .from(targetTable)
        .insert(baseRow)
        .select()
        .single();
      if (insertErr || !inserted) {
        console.error("Insert error:", insertErr);
        if (autoApproved) {
          await supabase.from("provider_submission_requests").update({ status: "awaiting_finance", payout_status: "failed" }).eq("id", submissionId).eq("status", "processing");
          await returnMealForCorrection(supabase, submission, "Automatic payout could not be prepared. Finance may release unchanged after the recording issue is resolved.");
        }
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to create payout record" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      record = inserted;
    }

    // ✅ APPROVAL NOTIFICATION — sent immediately, before the Yo payout result.
    // Only sent the first time (not on retry of a previously failed payout).
    const isRetry = (submission as any).payout_status === "failed";
    if (!isRetry && !isFinanceRelease) {
      try {
        const approvalSms = `Dear ${submission.provider_name}, your request to Great Agro Coffee for UGX ${numAmount.toLocaleString()} (${submission.description}) has been APPROVED by ${reviewerName}. Disbursement is being processed and you will receive a confirmation message shortly.`;
        await supabase.functions.invoke("send-sms", {
          body: {
            phone: cleanPhone,
            message: approvalSms,
            userName: submission.provider_name,
            messageType: "payout_confirmation",
            recipientEmail: submission.email || undefined,
            department: "Admin",
            triggeredBy: reviewer.id,
          },
        });
      } catch (e) {
        console.error("Approval SMS error:", e);
      }

      if (submission.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "payment-receipt",
              recipientEmail: submission.email,
              idempotencyKey: `provider-submission-approval-${submissionId}`,
              templateData: {
                recipientName: submission.provider_name,
                reference: submissionId.slice(-8).toUpperCase(),
                description: `APPROVED — ${submission.description}. Disbursement is being processed; you will receive a confirmation once funds are sent.`,
                invoiceNumber: submission.invoice_number || undefined,
                amount: `UGX ${numAmount.toLocaleString()}`,
                charges: numCharge > 0 ? `UGX ${numCharge.toLocaleString()}` : undefined,
                total: `UGX ${totalAmount.toLocaleString()}`,
                paymentMethod: "Pending disbursement",
                transactionId: submissionId,
                processedBy: reviewerName,
                approvedBy: reviewerName,
              },
            },
          });
        } catch (e) {
          console.error("Approval email error:", e);
        }
      }
    }

    // Trigger Yo Payout (skip entirely for cash payouts)
    const narrative =
      submission.request_type === "meal_plan"
        ? `Meal plan payment - ${submission.description} - ${submission.provider_name}`
        : submission.request_type === "support_staff_per_diem"
          ? `Support staff per-diem - ${submission.description} - ${submission.provider_name}`
          : `Service provider payment - ${submission.description} - ${submission.provider_name}`;

    const privateRef = `PSUB-${record.id.slice(0, 8)}-${Date.now()}`;
    let result: { success: boolean; transactionRef?: string | null; errorMessage?: string; statusMessage?: string; rawResponse?: string } =
      { success: false, transactionRef: null, errorMessage: "", statusMessage: "", rawResponse: "" };

    let yoStatus = "failed";
    let displayMessage = "Payment failed";
    let paymentMethodLabel = "Mobile Money (Yo Payments)";

    // Treasury pool: every provider / meal / per-diem payout draws from Operations
    const treasuryRef = `PSR-${record.id}`;
    const reservedTreasury = await treasuryReserve({
      account: "operations",
      amount: totalAmount,
      reference: treasuryRef,
      description: narrative,
      email: submission.email || null,
      name: submission.provider_name || cleanPhone,
      performedBy: reviewerName || "system",
      metadata: { provider_submission_id: record.id, request_type: submission.request_type },
    });
    if (!reservedTreasury.ok) {
      // Put it back in the queue so it can be released once the account is funded
      await supabase.from("provider_submission_requests")
        .update({ status: isFinanceRelease ? "awaiting_finance" : "pending", payout_status: "failed", payout_message: `Not funded: ${reservedTreasury.error || "Operations account empty"}` })
        .eq("id", submission.id).eq("status", "processing");
      if (autoApproved) await returnMealForCorrection(supabase, submission, `Automatic payout failed: ${reservedTreasury.error || "Operations account cannot cover payment"}. Finance may release unchanged when funded.`);
      return new Response(
        JSON.stringify({ ok: false, success: false, code: "TREASURY_INSUFFICIENT", error: reservedTreasury.error || "Operations / Procurement account cannot cover this payment" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (paymentMode === "cash") {
      // ─── CASH PAYOUT ────────────────────────────────────────────────
      // Admin has handed cash to the provider physically. No Yo call.
      yoStatus = "cash";
      displayMessage = "Cash disbursed to provider";
      paymentMethodLabel = "Cash";
      result.transactionRef = `CASH-${record.id.slice(0, 8)}-${Date.now()}`;
    } else if (paymentMode === "gosente") {
      // ─── GOSENTEPAY PAYOUT ──────────────────────────────────────────
      paymentMethodLabel = "Mobile Money (GosentePay)";
      try {
        // Match the format proven to work in dispatch-gosente-instant:
        // short ref, sanitized email, reason sliced to 120 chars.
        const gRef = `GSP-${record.id.slice(0, 8)}-${Date.now()}`;
        const emailRaw = (submission.email || "").trim();
        const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw);
        const payoutEmail = emailValid ? emailRaw : "finance@greatpearlcoffee.com";
        const shortReason =
          (submission.request_type === "meal_plan"
            ? `Meal plan ${submission.provider_name || ""}`
            : submission.request_type === "support_staff_per_diem"
              ? `Per-diem ${submission.provider_name || ""}`
              : `Provider payment ${submission.provider_name || ""}`
          ).replace(/\s+/g, " ").trim().slice(0, 120);
        console.log(`[GosentePay] payout ref=${gRef}`);
        const gResp = await gosenteWithdraw({
          phone: cleanPhone,
          amount: totalAmount,
          email: payoutEmail,
          reason: shortReason,
          ref: gRef,
        });
        console.log(`[GosentePay] status=${gResp?.status} body=${JSON.stringify(gResp?.body)}`);
        result.rawResponse = JSON.stringify(gResp?.body ?? gResp);
        result.transactionRef = gRef;
        if (isGosenteSuccess(gResp?.status ?? 0, gResp?.body ?? {})) {
          result.success = true;
          yoStatus = "success";
          displayMessage = "Payment sent via GosentePay";
        } else {
          const b: any = gResp?.body ?? {};
          const providerMsg =
            b?.message ||
            b?.data?.message ||
            b?.error ||
            b?.raw ||
            "GosentePay rejected disbursement";
          const detail = `GosentePay ${gResp?.status ?? ""}: ${String(providerMsg).slice(0, 200)}`.trim();
          result.errorMessage = detail;
          displayMessage = detail;
        }
      } catch (e: any) {
        console.error("[GosentePay] exception:", e);
        result.errorMessage = `GosentePay error: ${e?.message || "call failed"}`;
        displayMessage = result.errorMessage;
      }
    } else {
      // ─── MOBILE MONEY PAYOUT ────────────────────────────────────────
      result = await yoPayout({ phone: cleanPhone, amount: totalAmount, narrative, privateRef });
      const rawResp = result.rawResponse || "";
      const isPending22 =
        result.statusMessage?.includes("-22") || rawResp.includes("<StatusCode>-22</StatusCode>");
      displayMessage = result.errorMessage || "Payment failed";
      if (result.success) {
        yoStatus = "success";
        displayMessage = "Payment sent successfully";
      } else if (isPending22) {
        yoStatus = "pending_approval";
        displayMessage = "Payment sent, pending authorization in Yo dashboard";
      }
    }

    if (yoStatus === "failed") {
      await treasuryRelease({
        account: "operations",
        amount: totalAmount,
        reference: treasuryRef,
        description: `Payout failed — funds returned (${submission.provider_name || cleanPhone})`,
        performedBy: reviewerName || "system",
      });
    }

    await supabase
      .from(targetTable)
      .update({
        // Persist our private ref as fallback so the poller has something to query.
        yo_reference: result.transactionRef || privateRef,
        yo_status: yoStatus,
        yo_raw_response: paymentMode === "cash" ? "CASH_PAYOUT" : (result.rawResponse || null),
        updated_at: new Date().toISOString(),
      })
      .eq("id", record.id);

    // 🔁 If Yo failed (e.g. account not funded), keep submission as 'pending'
    // so it stays in the approval list and admin can re-click Approve & Pay
    // once the Yo wallet is funded. The existing payout record is reused on retry.
    const submissionStatus = yoStatus === "failed"
      ? (isFinanceRelease ? "awaiting_finance" : "pending")
      : "paid";
    await supabase
      .from("provider_submission_requests")
      .update({
        status: submissionStatus,
        reviewed_by: reviewer.id ?? submission.reviewed_by,
        reviewed_by_name: reviewerName,
        reviewed_at: new Date().toISOString(),
        payout_record_id: record.id,
        payout_status: yoStatus,
        payout_message: displayMessage,
        ...(isFinanceRelease ? { finance_released_by_name: reviewerName } : {}),
      })
      .eq("id", submissionId);

    // Notify provider via SMS
    try {
      if (yoStatus === "success" || yoStatus === "pending_approval" || yoStatus === "cash") {
        const shortRef = (result.transactionRef || record.id).slice(-8).toUpperCase();
        const smsMessage = yoStatus === "cash"
          ? `Dear ${submission.provider_name}, UGX ${totalAmount.toLocaleString()} has been handed to you in CASH by Great Agro Coffee. Ref: ${shortRef}. Thank you.`
          : `Dear ${submission.provider_name}, UGX ${totalAmount.toLocaleString()} has been sent from Great Agro Coffee. Ref: ${shortRef}. Thank you.`;
        // (PDF link added in disbursement email below; SMS kept short to avoid extra segments)
        await supabase.functions.invoke("send-sms", {
          body: {
            phone: cleanPhone,
            message: smsMessage,
            userName: submission.provider_name,
            messageType: "payout_confirmation",
            department: "Finance",
            triggeredBy: reviewer.id,
          },
        });
      }
    } catch (e) {
      console.error("SMS notify error:", e);
    }

    // Notify provider via Email
    try {
      if (yoStatus === "success" || yoStatus === "pending_approval" || yoStatus === "cash") {
        const shortRef = (result.transactionRef || record.id).slice(-8).toUpperCase();

        // 📄 Generate signed PDF receipt and upload to payment-receipts bucket so
        // the email carries a "Download PDF Receipt" button (matches the Finance
        // payout flow). Reference uses RCP-YYYYMMDD-XXXXX so /receipt-link can
        // resolve it later.
        let pdfUrl: string | undefined;
        const pdfRef = buildReceiptRef();
        try {
          const pdfBytes = generateReceiptPdfBytes({
            reference: pdfRef,
            paidToName: submission.provider_name,
            paidToPhone: cleanPhone,
            paidToEmail: submission.email || undefined,
            description: submission.description,
            invoiceNumber: submission.invoice_number || undefined,
            amount: numAmount,
            charges: numCharge,
            total: totalAmount,
            paymentMethod: paymentMethodLabel,
            transactionId: result.transactionRef || record.id,
            processedBy: reviewerName,
            approvedBy: reviewerName,
            approvedByEmail: reviewer.email || undefined,
            paidOn: new Date().toISOString(),
          });
          const year = new Date().getFullYear();
          const path = `${year}/${pdfRef}.pdf`;
          const { error: upErr } = await supabase.storage
            .from("payment-receipts")
            .upload(path, pdfBytes, {
              contentType: "application/pdf",
              upsert: true,
              cacheControl: "3600",
            });
          if (upErr) {
            console.error("PDF upload error:", upErr);
          } else {
            const { data: signed } = await supabase.storage
              .from("payment-receipts")
              .createSignedUrl(path, 60 * 60 * 24 * 365);
            pdfUrl = signed?.signedUrl;
            // Persist a searchable record so admins/AI can look up this receipt
            try {
              await supabase.from("generated_receipts").insert({
                reference: pdfRef,
                source: "provider_submission",
                source_id: submissionId,
                storage_bucket: "payment-receipts",
                storage_path: path,
                recipient_name: submission.provider_name,
                recipient_phone: cleanPhone,
                recipient_email: submission.email || null,
                amount: numAmount,
                charges: numCharge,
                total: totalAmount,
                payment_method: paymentMethodLabel,
                transaction_id: result.transactionRef || record.id,
                processed_by: reviewerName,
                description: submission.description,
                metadata: { payout_status: yoStatus, invoice_number: submission.invoice_number || null },
              });
            } catch (e) {
              console.error("generated_receipts insert error:", e);
            }
          }
        } catch (e) {
          console.error("PDF generation error:", e);
        }

        if (!submission.email) {
          // No email recipient — skip email but still try to send PDF link via SMS if generated
          if (pdfUrl) {
            try {
              const supaUrl = Deno.env.get("SUPABASE_URL")!;
              const link = await receiptLink(supaUrl, pdfRef);
              await supabase.functions.invoke("send-sms", {
                body: {
                  phone: cleanPhone,
                  message: `Great Agro Coffee — Download your receipt ${pdfRef}: ${link}`,
                  userName: submission.provider_name,
                  messageType: "payout_confirmation",
                  department: "Finance",
                  triggeredBy: reviewer.id,
                },
              });
            } catch (e) {
              console.error("PDF SMS error:", e);
            }
          }
        } else {
          await supabase.functions.invoke("send-transactional-email", {
          body: {
            templateName: "payment-receipt",
            recipientEmail: submission.email,
            idempotencyKey: `provider-submission-${submissionId}`,
            templateData: {
              recipientName: submission.provider_name,
              reference: shortRef,
              description: submission.description,
              invoiceNumber: submission.invoice_number || undefined,
              amount: `UGX ${numAmount.toLocaleString()}`,
              charges: numCharge > 0 ? `UGX ${numCharge.toLocaleString()}` : undefined,
              total: `UGX ${totalAmount.toLocaleString()}`,
            paymentMethod: paymentMethodLabel,
              transactionId: result.transactionRef || record.id,
              processedBy: reviewerName,
                approvedBy: reviewerName,
                pdfUrl,
            },
          },
        });
        }
      }
    } catch (e) {
      console.error("Email notify error:", e);
    }

    if (autoApproved) {
      const paid = yoStatus !== "failed";
      await supabase.from("provider_submission_requests").update({
        auto_approval_note: paid ? "Approved and paid automatically by the system; receipt queued" : `Approved automatically but payout failed — waiting for Finance: ${displayMessage}`,
      }).eq("id", submissionId);
      if (!paid) await returnMealForCorrection(supabase, submission, `Automatic payout failed: ${displayMessage}. Correct the plan or let Finance release unchanged.`);
      try {
        const { data: admins } = await supabase.from("employees").select("phone, name, email").ilike("email", "fauzakusa@greatpearlcoffee.com");
        for (const a of admins || []) {
          if (!(a as any).phone) continue;
          await supabase.functions.invoke("send-sms", { body: {
            phone: normalizePhone((a as any).phone),
            message: paid
              ? `Auto-approval: meal plan for ${submission.provider_name}, UGX ${totalAmount.toLocaleString()}, paid via GosentePay. Receipt queued.`
              : `Auto-approval: meal plan for ${submission.provider_name}, UGX ${totalAmount.toLocaleString()} could not be paid and is waiting for Finance.`,
            userName: (a as any).name, messageType: "payout_confirmation", recipientEmail: (a as any).email, department: "Finance", triggeredBy: reviewer.id,
          } });
        }
      } catch (e) {
        console.error("auto-approval admin notify error:", e);
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        autoApproved,
        status: yoStatus,
        message: displayMessage,
        recordId: record.id,
        ref: result.transactionRef,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("process-provider-submission error:", error);
    // Release the atomic claim so the admin can retry instead of being stuck
    // on "Already processing".
    try {
      const body = await req.clone().json().catch(() => ({} as any));
      if (body?.submissionId && (body?.action === "approve" || body?.action === "finance_release")) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const admin = createClient(supabaseUrl, serviceKey);
        await admin
          .from("provider_submission_requests")
          .update({ status: body.action === "finance_release" ? "awaiting_finance" : "pending" })
          .eq("id", body.submissionId)
          .eq("status", "processing");
      }
    } catch (releaseErr) {
      console.error("Failed to release stuck claim:", releaseErr);
    }
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});