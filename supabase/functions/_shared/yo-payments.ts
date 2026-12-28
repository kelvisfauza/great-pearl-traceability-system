import "./redact-logs.ts";
import { gatewayAirtime, gatewayCollection, gatewayPayout, yoGatewayConfig, type GatewayPayout } from "./yo-gateway.ts";
/**
 * Yo Payments Uganda - Mobile Money Payout Helper
 * API Docs: https://paymentsapi1.yo.co.ug/ybs/task.php
 * Uses XML-based API for acdepositfunds (sending money to mobile money accounts)
 */

const YO_API_URL = "https://paymentsapi1.yo.co.ug/ybs/task.php";

interface YoPayoutParams {
  phone: string;       // Must be 256XXXXXXXXX format
  amount: number;
  narrative: string;   // Payment description/reason
  privateRef?: string; // Our own PrivateTransactionReference (used to poll status later)
  /**
   * What to do when the payment server cannot say whether Yo took the request.
   * "throw": for callers that keep a thrown error as uncertain (money stays secured, never resent).
   * "pending" (default): answered like Yo's awaiting-authorisation reply (StatusCode:-22), which
   * every caller already keeps without refunding or resending; transactionRef is our reference so
   * the status checker can look it up.
   */
  unclear?: "throw" | "pending";
}

interface YoPayoutResult {
  success: boolean;
  transactionRef?: string;
  statusMessage?: string;
  errorMessage?: string;
  rawResponse?: string;
  /** True when the outcome is not known; the money must stay secured and nothing may be resent. */
  uncertain?: boolean;
}

/**
 * Determine the AccountProviderCode based on the phone number prefix.
 * MTN Uganda: 077, 078, 076
 * Airtel Uganda: 070, 075, 074
 */
function getProviderCode(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // Remove country code to get local number
  const local = digits.startsWith("256") ? "0" + digits.slice(3) : digits;

  if (local.startsWith("077") || local.startsWith("078") || local.startsWith("076") || local.startsWith("079")) {
    return "MTN";
  }
  if (local.startsWith("070") || local.startsWith("075") || local.startsWith("074")) {
    return "AIRTEL";
  }
  // Default to MTN
  return "MTN";
}

/**
 * Build the XML request body for Yo Payments acwithdrawfunds (send money TO a phone)
 */
function buildYoXmlRequest(username: string, password: string, params: YoPayoutParams): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<AutoCreate>
  <Request>
    <APIUsername>${username}</APIUsername>
    <APIPassword>${password}</APIPassword>
    <Method>acwithdrawfunds</Method>
    <NonBlocking>TRUE</NonBlocking>
    <Amount>${params.amount}</Amount>
    <Account>${params.phone}</Account>
    <AccountProviderCode>${getProviderCode(params.phone)}</AccountProviderCode>
    <Narrative>${escapeXml(params.narrative)}</Narrative>
${params.privateRef ? `    <PrivateTransactionReference>${escapeXml(params.privateRef)}</PrivateTransactionReference>\n` : ""}
  </Request>
</AutoCreate>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Parse Yo Payments XML response
 * Success response contains: <Status>OK</Status> and <TransactionReference>...</TransactionReference>
 * Error response contains: <Status>ERROR</Status> and <StatusMessage>...</StatusMessage>
 */
function parseYoResponse(xml: string): YoPayoutResult {
  const statusMatch = xml.match(/<Status>(.*?)<\/Status>/);
  const status = statusMatch?.[1]?.trim();

  const txRefMatch = xml.match(/<TransactionReference>(.*?)<\/TransactionReference>/);
  const statusMsgMatch = xml.match(/<StatusMessage>(.*?)<\/StatusMessage>/);
  const statusCodeMatch = xml.match(/<StatusCode>(.*?)<\/StatusCode>/);
  const statusCode = statusCodeMatch?.[1]?.trim();

  // StatusCode -22 means "extra authorization required" — treat as pending, not failure
  const isPendingAuthorization = statusCode === '-22';

  if (status === "OK" || isPendingAuthorization) {
    return {
      success: !isPendingAuthorization,
      transactionRef: txRefMatch?.[1]?.trim() || undefined,
      statusMessage: isPendingAuthorization
        ? `StatusCode:-22 ${statusMsgMatch?.[1]?.trim() || 'Pending authorization'}`
        : (statusMsgMatch?.[1]?.trim() || "Transaction accepted"),
      rawResponse: xml,
    };
  }

  const rawMsg = statusMsgMatch?.[1]?.trim() || `Yo Payments returned status: ${status}`;
  if (isUnfundedYo(rawMsg, statusCode)) {
    return {
      success: false,
      errorMessage: "Company mobile money disbursement account has insufficient float",
      statusMessage: "Company mobile money disbursement account has insufficient float",
      rawResponse: xml,
    };
  }

  return {
    success: false,
    errorMessage: rawMsg,
    statusMessage: statusMsgMatch?.[1]?.trim(),
    rawResponse: xml,
  };
}

// Detect insufficient float / unfunded Yo Payments account so the UI can surface a
// clear "Account not funded" error.
function isUnfundedYo(message: string, statusCode?: string | null): boolean {
  const lower = message.toLowerCase();
  return lower.includes("insufficient") ||
    lower.includes("not enough") ||
    lower.includes("balance") ||
    lower.includes("no funds") ||
    lower.includes("unfunded") ||
    lower.includes("float") ||
    lower.includes("low funds") ||
    statusCode === "1217" || // Yo: insufficient funds on payment account
    statusCode === "10403" ||
    statusCode === "-13"; // Yo: payment account balance too low
}

const UNFUNDED_MESSAGE = "Company mobile money disbursement account has insufficient float";

/** The payment server accepts only plain single-line text of 3 to 160 characters. */
export function gatewayNarrative(text: string): string {
  const plain = text.replace(/[^\P{C}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160).trim();
  return plain.length >= 3 ? plain : "Payment";
}

/**
 * Turns the payment server's answer into the shape direct Yo calls return.
 * An uncertain outcome is thrown, never returned as a failure: Yo may have the request,
 * so the caller must keep the money secured and reconcile by reference.
 */
export function gatewayResultToYo(r: GatewayPayout, reference: string, unclear: "throw" | "pending" = "throw"): YoPayoutResult {
  if (r.outcome === "succeeded") return { success: true, transactionRef: r.transactionRef || reference, statusMessage: r.statusMessage || "Transaction accepted" };
  if (r.outcome === "pending") {
    if (r.reason === "provider_awaiting_authorization" || r.statusCode === "-22") {
      return { success: false, transactionRef: r.transactionRef || reference, statusMessage: `StatusCode:-22 ${r.statusMessage || "Pending authorization"}` };
    }
    return { success: true, transactionRef: r.transactionRef || reference, statusMessage: r.statusMessage || "Transaction accepted" };
  }
  if (r.outcome === "failed") {
    const message = r.statusMessage || (r.reason.startsWith("gateway_refused_")
      ? `The payment server refused this request before asking Yo (${r.reason.replace("gateway_refused_", "")})`
      : r.reason === "not_sent_connection_not_made" ? "The payment server could not reach Yo; nothing was sent" : `Yo Payments rejected the transfer (${r.reason || "no reason given"})`);
    if (r.statusMessage && isUnfundedYo(r.statusMessage, r.statusCode)) return { success: false, errorMessage: UNFUNDED_MESSAGE, statusMessage: UNFUNDED_MESSAGE };
    return { success: false, errorMessage: message, statusMessage: r.statusMessage || undefined };
  }
  if (unclear === "pending") {
    return { success: false, uncertain: true, transactionRef: reference, statusMessage: `StatusCode:-22 Outcome not confirmed yet (${r.reason || "no reason"}). Do not pay again until reference ${reference} is checked.` };
  }
  throw new Error(`payment server outcome unknown (${r.reason || "no reason"}) for reference ${reference}`);
}

/** The payment server's answer when it does not have the airtime or collection operation yet. */
const NOT_OFFERED = "gateway_refused_not_offered_yet";
const GATEWAY_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;

/** One alert for administrators when a payout's outcome is unknown. Never blocks or fails the payout path. */
async function noteUnclearPayout(reference: string, amount: number, phone: string, reason: string, what = "A mobile money payout", advice = "Do not pay it again until it has been checked."): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/treasury_alerts`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({
        alert_type: "payout_uncertain", reference, amount_required: amount,
        message: `${what} of UGX ${amount.toLocaleString()} to the number ending ${phone.slice(-3)} has an unclear outcome (reference ${reference}). ${advice}`,
        metadata: { reason, reference },
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    console.error(`[Yo Payments] Could not save the unclear-payout alert for ${reference}: ${e instanceof Error ? e.message : e}`);
  }
}

/**
 * Send money to a mobile money account via Yo Payments
 */
export async function yoPayout(params: YoPayoutParams): Promise<YoPayoutResult> {
  // The payment server needs a saved reference, whole shillings and a 256 number; anything else keeps the direct call.
  const gatewayPhone = normalizePhone(String(params.phone || ""));
  const fits = !!params.privateRef && GATEWAY_REFERENCE.test(params.privateRef) && Number.isInteger(params.amount) && /^256[0-9]{9}$/.test(gatewayPhone);
  const gateway = fits ? yoGatewayConfig((n) => Deno.env.get(n)) : null;
  if (gateway) {
    console.log(`[Yo Payments] Sending UGX ${params.amount} through the payment server, reference ${params.privateRef}`);
    const sent = await gatewayPayout(gateway, {
      reference: params.privateRef!,
      phone: gatewayPhone,
      amount: params.amount,
      narrative: gatewayNarrative(params.narrative),
      providerCode: getProviderCode(gatewayPhone),
    });
    console.log(`[Yo Payments] Payment server answered ${sent.outcome} (${sent.reason}) for ${params.privateRef}`);
    if (sent.outcome === "uncertain") await noteUnclearPayout(params.privateRef!, params.amount, gatewayPhone, sent.reason);
    return gatewayResultToYo(sent, params.privateRef!, params.unclear ?? "pending");
  }

  const username = Deno.env.get("YO_API_USERNAME");
  const password = Deno.env.get("YO_API_PASSWORD");

  if (!username || !password) {
    return { success: false, errorMessage: "Yo Payments API credentials not configured" };
  }

  const xmlBody = buildYoXmlRequest(username, password, params);

  console.log(`[Yo Payments] Sending UGX ${params.amount} to ${params.phone} (${getProviderCode(params.phone)})`);

  try {
    const response = await fetch(YO_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/xml",
        "Content-Transfer-Encoding": "text",
      },
      body: xmlBody,
    });

    const responseText = await response.text();
    console.log(`[Yo Payments] HTTP ${response.status}, Response: ${responseText}`);

    if (!response.ok) {
      return {
        success: false,
        errorMessage: `Yo Payments HTTP error: ${response.status}`,
        rawResponse: responseText,
      };
    }

    return parseYoResponse(responseText);
  } catch (error) {
    const errMsg = error instanceof Error ? (error as Error).message : "Unknown error";
    console.error(`[Yo Payments] Error: ${errMsg}`);
    return { success: false, errorMessage: errMsg };
  }
}

/**
 * Send AIRTIME directly to a mobile subscriber via Yo Payments
 * (Method: acsendairtimemobile). Network is auto-detected from MSISDN.
 * Requires that your Yo account holds airtime stock (UGX-MTNAT / UGX-AIRAT).
 */
export async function yoSendAirtime(params: YoPayoutParams): Promise<YoPayoutResult> {
  // Yo accepts transactions only from the payment server's address, so airtime goes through it when it is switched on.
  const gatewayPhone = normalizePhone(String(params.phone || ""));
  const gateway = Number.isInteger(params.amount) && /^256[0-9]{9}$/.test(gatewayPhone) ? yoGatewayConfig((n) => Deno.env.get(n)) : null;
  airtimeGateway: if (gateway) {
    // A new reference for every attempt: the payment server never sends the same reference twice.
    const reference = params.privateRef && GATEWAY_REFERENCE.test(params.privateRef) ? params.privateRef : attemptReference("AIR");
    console.log(`[Yo Airtime] Sending UGX ${params.amount} airtime through the payment server, reference ${reference}`);
    const sent = await gatewayAirtime(gateway, { reference, phone: gatewayPhone, amount: params.amount, narrative: gatewayNarrative(params.narrative) });
    console.log(`[Yo Airtime] Payment server answered ${sent.outcome} (${sent.reason}) for ${reference}`);
    // A payment server that has not been updated yet never asked Yo, so the direct call below is still safe.
    if (sent.outcome === "failed" && sent.reason === NOT_OFFERED) break airtimeGateway;
    if (sent.outcome === "uncertain") await noteUnclearPayout(reference, params.amount, gatewayPhone, sent.reason, "An airtime send", "Do not send it again until it has been checked.");
    return gatewayResultToYo(sent, reference, params.unclear ?? "pending");
  }

  const username = Deno.env.get("YO_API_USERNAME");
  const password = Deno.env.get("YO_API_PASSWORD");

  if (!username || !password) {
    return { success: false, errorMessage: "Yo Payments API credentials not configured" };
  }

  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<AutoCreate>
  <Request>
    <APIUsername>${username}</APIUsername>
    <APIPassword>${password}</APIPassword>
    <Method>acsendairtimemobile</Method>
    <NonBlocking>TRUE</NonBlocking>
    <Amount>${params.amount}</Amount>
    <Account>${params.phone}</Account>
    <Narrative>${escapeXml(params.narrative)}</Narrative>
  </Request>
</AutoCreate>`;

  console.log(`[Yo Airtime] Sending UGX ${params.amount} airtime to ${params.phone}`);

  try {
    const response = await fetch(YO_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/xml", "Content-Transfer-Encoding": "text" },
      body: xmlBody,
    });
    const responseText = await response.text();
    console.log(`[Yo Airtime] HTTP ${response.status}, Response: ${responseText}`);

    if (!response.ok) {
      return {
        success: false,
        errorMessage: `Yo Payments HTTP error: ${response.status}`,
        rawResponse: responseText,
      };
    }
    return parseYoResponse(responseText);
  } catch (error) {
    const errMsg = error instanceof Error ? (error as Error).message : "Unknown error";
    console.error(`[Yo Airtime] Error: ${errMsg}`);
    return { success: false, errorMessage: errMsg };
  }
}

function attemptReference(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export interface YoCollectParams {
  /** Our saved reference for this prompt; sent to Yo as both ExternalReference and PrivateTransactionReference. */
  reference: string;
  phone: string;
  amount: number;
  narrative: string;
  providerReferenceText?: string;
  notifyUrl?: string;
  failureUrl?: string;
}

export interface YoCollectResult {
  /** True when the prompt was accepted, or may have been: keep the saved request pending and never start it again. */
  started: boolean;
  /** True when the answer was lost; the payer may still receive the prompt. */
  uncertain?: boolean;
  transactionRef?: string;
  statusCode?: string;
  errorMessage?: string;
}

/**
 * Ask a payer to approve a mobile money payment (acdepositfunds). Goes through the payment
 * server when it is switched on, because Yo accepts transactions only from that address.
 */
export async function yoCollect(params: YoCollectParams): Promise<YoCollectResult> {
  const phone = normalizePhone(String(params.phone || ""));
  const fits = GATEWAY_REFERENCE.test(params.reference) && Number.isInteger(params.amount) && /^256[0-9]{9}$/.test(phone);
  const gateway = fits ? yoGatewayConfig((n) => Deno.env.get(n)) : null;
  collectGateway: if (gateway) {
    console.log(`[Yo Collect] Requesting UGX ${params.amount} through the payment server, reference ${params.reference}`);
    const sent = await gatewayCollection(gateway, {
      reference: params.reference, phone, amount: params.amount, narrative: gatewayNarrative(params.narrative),
      providerCode: getProviderCode(phone),
      providerReferenceText: params.providerReferenceText ? gatewayNarrative(params.providerReferenceText).slice(0, 80).trim() : undefined,
      notifyUrl: params.notifyUrl, failureUrl: params.failureUrl,
    });
    console.log(`[Yo Collect] Payment server answered ${sent.outcome} (${sent.reason}) for ${params.reference}`);
    if (sent.outcome === "failed" && sent.reason === NOT_OFFERED) break collectGateway;
    if (sent.outcome === "failed") {
      const message = sent.statusMessage || (sent.reason.startsWith("gateway_refused_")
        ? `The payment server refused this request before asking Yo (${sent.reason.replace("gateway_refused_", "")})`
        : sent.reason === "not_sent_connection_not_made" ? "The payment server could not reach Yo; nothing was sent" : `Yo Payments rejected the request (${sent.reason || "no reason given"})`);
      return { started: false, statusCode: sent.statusCode ?? undefined, errorMessage: message };
    }
    if (sent.outcome === "uncertain") {
      await noteUnclearPayout(params.reference, params.amount, phone, sent.reason, "A mobile money collection request", "Do not ask the payer again until it has been checked.");
      return { started: true, uncertain: true, statusCode: sent.statusCode ?? undefined };
    }
    return { started: true, transactionRef: sent.transactionRef ?? undefined, statusCode: sent.statusCode ?? undefined };
  }

  const username = Deno.env.get("YO_API_USERNAME");
  const password = Deno.env.get("YO_API_PASSWORD");
  if (!username || !password) return { started: false, errorMessage: "Yo Payments API credentials not configured" };
  const optional = (tag: string, value?: string) => value ? `<${tag}>${escapeXml(value)}</${tag}>` : "";
  const xml = `<?xml version="1.0" encoding="UTF-8"?><AutoCreate><Request><APIUsername>${username}</APIUsername><APIPassword>${password}</APIPassword><Method>acdepositfunds</Method><NonBlocking>TRUE</NonBlocking><Amount>${params.amount}</Amount><Account>${phone}</Account><AccountProviderCode>${getProviderCode(phone)}</AccountProviderCode><Narrative>${escapeXml(params.narrative)}</Narrative><ExternalReference>${escapeXml(params.reference)}</ExternalReference><PrivateTransactionReference>${escapeXml(params.reference)}</PrivateTransactionReference>${optional("ProviderReferenceText", params.providerReferenceText)}${optional("InstantNotificationUrl", params.notifyUrl)}${optional("FailureNotificationUrl", params.failureUrl)}</Request></AutoCreate>`;
  const response = await fetch(YO_API_URL, { method: "POST", headers: { "Content-Type": "text/xml", "Content-Transfer-Encoding": "text" }, body: xml });
  const text = await response.text();
  const tag = (name: string) => text.match(new RegExp(`<${name}>(.*?)</${name}>`))?.[1]?.trim();
  const statusCode = tag("StatusCode");
  console.log(`[Yo Collect] HTTP ${response.status}, status ${tag("Status")}, code ${statusCode}`);
  const started = tag("Status") === "OK" || statusCode === "-22" || statusCode === "1";
  return { started, transactionRef: tag("TransactionReference"), statusCode, errorMessage: started ? undefined : tag("StatusMessage") || tag("ErrorMessage") || "Yo Payments rejected the request" };
}

/**
 * Normalize phone number to 256XXXXXXXXX format
 */
export function normalizePhone(phone: string): string {
  let clean = phone.replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "256" + clean.slice(1);
  if (!clean.startsWith("256")) clean = "256" + clean;
  return clean;
}
