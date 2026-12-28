import "./redact-logs.ts";
import { gatewayPayout, yoGatewayConfig, type GatewayPayout } from "./yo-gateway.ts";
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
   * Send through YEDA's own payment server when it is switched on. Only for callers that
   * save privateRef before calling and treat a thrown error as "uncertain, never resend".
   */
  viaGateway?: boolean;
}

interface YoPayoutResult {
  success: boolean;
  transactionRef?: string;
  statusMessage?: string;
  errorMessage?: string;
  rawResponse?: string;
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
export function gatewayResultToYo(r: GatewayPayout, reference: string): YoPayoutResult {
  if (r.outcome === "succeeded") return { success: true, transactionRef: r.transactionRef || undefined, statusMessage: r.statusMessage || "Transaction accepted" };
  if (r.outcome === "pending") {
    if (r.reason === "provider_awaiting_authorization" || r.statusCode === "-22") {
      return { success: false, transactionRef: r.transactionRef || undefined, statusMessage: `StatusCode:-22 ${r.statusMessage || "Pending authorization"}` };
    }
    return { success: true, transactionRef: r.transactionRef || undefined, statusMessage: r.statusMessage || "Transaction accepted" };
  }
  if (r.outcome === "failed") {
    const message = r.statusMessage || (r.reason.startsWith("gateway_refused_")
      ? `The payment server refused this request before asking Yo (${r.reason.replace("gateway_refused_", "")})`
      : r.reason === "not_sent_connection_not_made" ? "The payment server could not reach Yo; nothing was sent" : `Yo Payments rejected the transfer (${r.reason || "no reason given"})`);
    if (r.statusMessage && isUnfundedYo(r.statusMessage, r.statusCode)) return { success: false, errorMessage: UNFUNDED_MESSAGE, statusMessage: UNFUNDED_MESSAGE };
    return { success: false, errorMessage: message, statusMessage: r.statusMessage || undefined };
  }
  throw new Error(`payment server outcome unknown (${r.reason || "no reason"}) for reference ${reference}`);
}

/**
 * Send money to a mobile money account via Yo Payments
 */
export async function yoPayout(params: YoPayoutParams): Promise<YoPayoutResult> {
  const gateway = params.viaGateway && params.privateRef && Number.isInteger(params.amount) ? yoGatewayConfig((n) => Deno.env.get(n)) : null;
  if (gateway) {
    console.log(`[Yo Payments] Sending UGX ${params.amount} through the payment server, reference ${params.privateRef}`);
    const sent = await gatewayPayout(gateway, {
      reference: params.privateRef!,
      phone: params.phone,
      amount: params.amount,
      narrative: gatewayNarrative(params.narrative),
      providerCode: getProviderCode(params.phone),
    });
    console.log(`[Yo Payments] Payment server answered ${sent.outcome} (${sent.reason}) for ${params.privateRef}`);
    return gatewayResultToYo(sent, params.privateRef!);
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

/**
 * Normalize phone number to 256XXXXXXXXX format
 */
export function normalizePhone(phone: string): string {
  let clean = phone.replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "256" + clean.slice(1);
  if (!clean.startsWith("256")) clean = "256" + clean;
  return clean;
}
