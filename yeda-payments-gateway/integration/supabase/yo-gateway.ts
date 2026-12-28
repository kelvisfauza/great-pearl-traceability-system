/**
 * YEDA Payments Gateway adapter for server-side (Edge Function) callers.
 *
 * NOT WIRED IN. Nothing imports this file, and it stays off unless the server
 * secret YO_GATEWAY_ENABLED is exactly "true" and the gateway address and key are set.
 * It lives outside supabase/functions on purpose so no live workflow can pick it up.
 * See docs/INTEGRATION_PLAN.md before moving it.
 *
 * It never runs in a browser or phone: the signing secret is a server secret.
 */
export type GatewayOutcome = "succeeded" | "pending" | "failed" | "uncertain";

export interface GatewayConfig {
  url: string;
  keyId: string;
  secret: string;
}

export interface GatewayPayout {
  /** failed = Yo was never asked or Yo clearly refused. uncertain = never resend; look up, then reconcile. */
  outcome: GatewayOutcome;
  reason: string;
  duplicate: boolean;
  transactionRef: string | null;
  statusCode: string | null;
  statusMessage: string | null;
}

export interface GatewayStatus {
  /** Same meaning as resolveYoTransactionStatus: anything not final is "pending". */
  resolvedStatus: "completed" | "failed" | "pending";
  lookup: string;
  statusCode: string | null;
  statusMessage: string | null;
}

type EnvGet = (name: string) => string | undefined;

/** Returns null unless the gateway is switched on and fully configured. */
export function yoGatewayConfig(get: EnvGet): GatewayConfig | null {
  if (get("YO_GATEWAY_ENABLED") !== "true") return null;
  const url = (get("YO_GATEWAY_URL") ?? "").replace(/\/+$/, "");
  const keyId = get("YO_GATEWAY_KEY_ID") ?? "";
  const secret = get("YO_GATEWAY_HMAC_SECRET") ?? "";
  if (!url.startsWith("https://") || !keyId || secret.length < 32) return null;
  return { url, keyId, secret };
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function signGatewayRequest(secret: string, method: string, path: string, timestamp: string, nonce: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const bodyHash = hex(await crypto.subtle.digest("SHA-256", enc.encode(body)));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const text = ["v1", method.toUpperCase(), path, timestamp, nonce, bodyHash].join("\n");
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}

async function call(cfg: GatewayConfig, method: "GET" | "POST", path: string, payload: unknown, timeoutMs: number): Promise<{ status: number; json: any }> {
  const body = method === "GET" ? "" : JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const headers: Record<string, string> = {
    "X-YEDA-Key-Id": cfg.keyId,
    "X-YEDA-Timestamp": timestamp,
    "X-YEDA-Nonce": nonce,
    "X-YEDA-Signature": await signGatewayRequest(cfg.secret, method, path, timestamp, nonce, body),
    "Content-Type": "application/json",
  };
  const response = await fetch(cfg.url + path, { method, headers, body: method === "GET" ? undefined : body, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
  return { status: response.status, json: await response.json().catch(() => null) };
}

/**
 * Gateway replies that prove Yo was never asked for this request. A 409 is left out:
 * it means this reference was already used with other details, so a person must look.
 */
const NOT_SENT_STATUS = new Set([401, 413, 415, 422, 429]);

/**
 * Sends one approved payout. `reference` must be the reference already saved on the
 * approved request (for example payout_ref / ledger reference); this function never invents one.
 * Never call it again with a new reference because of an "uncertain" result.
 */
export async function gatewayPayout(cfg: GatewayConfig, p: { reference: string; phone: string; amount: number; narrative: string; providerCode?: string }): Promise<GatewayPayout> {
  return send(cfg, "/v1/yo/payouts", { reference: p.reference, amount: p.amount, msisdn: p.phone, narrative: p.narrative, ...(p.providerCode ? { account_provider_code: p.providerCode } : {}) }, false);
}

/** Sends airtime to one phone. Same rules as a payout: one reference, one request, never resent when uncertain. */
export async function gatewayAirtime(cfg: GatewayConfig, p: { reference: string; phone: string; amount: number; narrative: string }): Promise<GatewayPayout> {
  return send(cfg, "/v1/yo/airtime", { reference: p.reference, amount: p.amount, msisdn: p.phone, narrative: p.narrative }, true);
}

/**
 * Sends a payment prompt to a payer's phone. "pending" is the normal answer; the final result
 * arrives at notifyUrl / failureUrl or through a status lookup on the same reference.
 */
export async function gatewayCollection(cfg: GatewayConfig, p: { reference: string; phone: string; amount: number; narrative: string; providerCode?: string; providerReferenceText?: string; notifyUrl?: string; failureUrl?: string }): Promise<GatewayPayout> {
  return send(cfg, "/v1/yo/collections", {
    reference: p.reference, amount: p.amount, msisdn: p.phone, narrative: p.narrative,
    ...(p.providerCode ? { account_provider_code: p.providerCode } : {}),
    ...(p.providerReferenceText ? { provider_reference_text: p.providerReferenceText } : {}),
    ...(p.notifyUrl ? { notify_url: p.notifyUrl } : {}),
    ...(p.failureUrl ? { failure_url: p.failureUrl } : {}),
  }, true);
}

const SWITCHED_OFF = new Set(["payouts_disabled", "airtime_disabled", "collections_disabled", "store_unavailable"]);

/** newRoute: a 404 or 405 means the payment server does not offer this operation yet, so Yo was never asked. */
async function send(cfg: GatewayConfig, path: string, payload: unknown, newRoute: boolean): Promise<GatewayPayout> {
  const blank = { duplicate: false, transactionRef: null, statusCode: null, statusMessage: null };
  let res: { status: number; json: any };
  try {
    res = await call(cfg, "POST", path, payload, 150_000);
  } catch {
    return { ...blank, outcome: "uncertain", reason: "gateway_unreachable_or_timed_out" };
  }
  if (res.status === 200 && res.json && typeof res.json.state === "string") {
    const state = res.json.state as string;
    const outcome: GatewayOutcome = state === "succeeded" || state === "pending" || state === "failed" ? state : "uncertain";
    return {
      outcome,
      reason: String(res.json.state_reason ?? ""),
      duplicate: res.json.duplicate === true,
      transactionRef: res.json.provider?.transaction_reference ?? null,
      statusCode: res.json.provider?.status_code ?? null,
      statusMessage: res.json.provider?.status_message ?? null,
    };
  }
  if (NOT_SENT_STATUS.has(res.status) || (res.status === 503 && SWITCHED_OFF.has(res.json?.error))) {
    return { ...blank, outcome: "failed", reason: `gateway_refused_${res.json?.error ?? res.status}` };
  }
  if (newRoute && (res.status === 404 || res.status === 405)) {
    return { ...blank, outcome: "failed", reason: "gateway_refused_not_offered_yet" };
  }
  return { ...blank, outcome: "uncertain", reason: `gateway_http_${res.status}` };
}

/** Status lookup. A lookup that cannot be completed is "pending", never "failed". */
export async function gatewayStatus(cfg: GatewayConfig, reference: string): Promise<GatewayStatus> {
  try {
    const res = await call(cfg, "POST", "/v1/yo/status", { reference }, 90_000);
    const lookup = res.status === 200 ? String(res.json?.lookup ?? "unknown") : `gateway_http_${res.status}`;
    return {
      resolvedStatus: lookup === "succeeded" ? "completed" : lookup === "failed" ? "failed" : "pending",
      lookup,
      statusCode: res.json?.provider?.status_code ?? null,
      statusMessage: res.json?.provider?.status_message ?? null,
    };
  } catch {
    return { resolvedStatus: "pending", lookup: "gateway_unreachable_or_timed_out", statusCode: null, statusMessage: null };
  }
}

export async function gatewayBalance(cfg: GatewayConfig): Promise<{ ok: true; totalUgx: number; balances: Array<{ currency: string; balance: number }> } | { ok: false; error: string }> {
  try {
    const res = await call(cfg, "POST", "/v1/yo/balance", {}, 90_000);
    if (res.status !== 200 || !Array.isArray(res.json?.balances)) return { ok: false, error: String(res.json?.error ?? `gateway_http_${res.status}`) };
    const balances = res.json.balances.map((b: any) => ({ currency: String(b.currency), balance: Number(b.balance) }));
    return { ok: true, totalUgx: Number(res.json.total_ugx), balances };
  } catch {
    return { ok: false, error: "gateway_unreachable_or_timed_out" };
  }
}
