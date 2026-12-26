// Rings and alerts iPhones through Apple's push service, for the phone app's own server.
// Secrets: APNS_AUTH_KEY (the .p8 key file's contents), APNS_KEY_ID, APNS_TEAM_ID; APNS_BUNDLE_ID is optional.

const BUNDLE_ID = "app.p0ab47c693f364407b03cde1f9684ac9a";
const LIVE = "https://api.push.apple.com";
// An app installed straight from a development build holds an address only Apple's test service knows.
const TEST = "https://api.sandbox.push.apple.com";
const MAX_PUSHES = 200;
const SEND_TIMEOUT_MS = 5000;
// Apple accepts a signed token for an hour and refuses one renewed more often than every 20 minutes.
const TOKEN_LIFE_MS = 40 * 60_000;
/** What an iPhone's push address looks like; anything else is never sent to Apple. */
const ADDRESS = /^[0-9a-f]{32,400}$/i;

export interface AppleRequest {
  /** Only asks whether the key is saved. */
  check?: boolean;
  /** Only asks whether Apple can be reached from here; sends nothing to any phone. */
  probe?: boolean;
  /** `voip`: sent to the phone's calling address, which opens the iPhone's own full-screen call screen. */
  pushes?: { token: string; payload: Record<string, unknown>; collapseId?: string; expiresIn?: number; voip?: boolean }[];
}
type Push = NonNullable<AppleRequest["pushes"]>[number];

function keys() {
  const key = Deno.env.get("APNS_AUTH_KEY")?.trim();
  const keyId = Deno.env.get("APNS_KEY_ID")?.trim();
  const teamId = Deno.env.get("APNS_TEAM_ID")?.trim();
  return key && keyId && teamId ? { key, keyId, teamId } : null;
}

const base64url = (bytes: Uint8Array | string) => {
  const text = typeof bytes === "string" ? bytes : String.fromCharCode(...bytes);
  return btoa(text).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
};

let signed: { token: string; at: number; keyId: string } | null = null;

async function providerToken(): Promise<string> {
  const found = keys();
  if (!found) throw new Error("Apple push key is not set");
  if (signed && signed.keyId === found.keyId && Date.now() - signed.at < TOKEN_LIFE_MS) return signed.token;
  // The key is pasted from a file: with or without its first and last lines, and with real or written line breaks.
  const body = found.key.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const unsigned = `${base64url(JSON.stringify({ alg: "ES256", kid: found.keyId }))}.${base64url(JSON.stringify({ iss: found.teamId, iat: Math.floor(Date.now() / 1000) }))}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned)));
  signed = { token: `${unsigned}.${base64url(signature)}`, at: Date.now(), keyId: found.keyId };
  return signed.token;
}

async function sendTo(host: string, push: Push, bearer: string | null): Promise<{ status: number; reason: string }> {
  const bundle = Deno.env.get("APNS_BUNDLE_ID")?.trim() || BUNDLE_ID;
  const headers: Record<string, string> = {
    // A call for the phone's own call screen travels on the app's calling topic.
    "apns-topic": push.voip ? `${bundle}.voip` : bundle,
    "apns-push-type": push.voip ? "voip" : "alert",
    "apns-priority": "10",
    "apns-expiration": String(push.expiresIn && push.expiresIn > 0 ? Math.floor(Date.now() / 1000) + push.expiresIn : 0),
    "content-type": "application/json",
  };
  if (bearer) headers["authorization"] = `bearer ${bearer}`;
  if (push.collapseId) headers["apns-collapse-id"] = push.collapseId.slice(0, 64);
  const response = await fetch(`${host}/3/device/${push.token}`, { method: "POST", headers, body: JSON.stringify(push.payload), signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
  const text = await response.text();
  let reason = "";
  try {
    reason = text ? String((JSON.parse(text) as { reason?: unknown }).reason ?? "") : "";
  } catch {
    reason = text.slice(0, 80);
  }
  return { status: response.status, reason };
}

async function send(push: Push, bearer: string) {
  try {
    let answer = await sendTo(LIVE, push, bearer);
    if (answer.status === 400 && answer.reason === "BadDeviceToken") {
      // Only a delivery by the test service counts: a key made for live phones alone is refused there,
      // and that refusal says nothing about the key or the phone.
      const test = await sendTo(TEST, push, bearer).catch(() => null);
      if (test?.status === 200) answer = test;
    }
    return { token: push.token, ok: answer.status === 200, status: answer.status, reason: answer.reason };
  } catch (failure) {
    return { token: push.token, ok: false, status: 0, reason: failure instanceof Error ? failure.message : "failed" };
  }
}

/** Answers the phone app's server. Business answers are `ok: false` with the reason, never a thrown error. */
export async function applePushes(request: AppleRequest): Promise<Record<string, unknown>> {
  const configured = !!keys();
  if (request.check) return { ok: true, configured };
  if (request.probe) {
    try {
      // No key and no real phone: Apple refuses it, which is the proof it was reached.
      return { ok: true, configured, probe: await sendTo(LIVE, { token: "0".repeat(64), payload: { aps: {} } }, null) };
    } catch (failure) {
      return { ok: false, configured, error: failure instanceof Error ? failure.message : "failed" };
    }
  }
  if (!configured) return { ok: false, configured, error: "Apple push key is not set." };
  const pushes = (Array.isArray(request.pushes) ? request.pushes : []).filter(
    (push) => push && typeof push.token === "string" && ADDRESS.test(push.token) && push.payload && typeof push.payload === "object",
  );
  if (pushes.length === 0 || pushes.length > MAX_PUSHES) return { ok: false, configured, error: "Nothing to send." };
  let bearer: string;
  try {
    bearer = await providerToken();
  } catch (failure) {
    console.error("apple push key:", failure instanceof Error ? failure.message : failure);
    return { ok: false, configured, error: "Apple push key could not be read." };
  }
  const results = await Promise.all(pushes.map((push) => send(push, bearer)));
  for (const result of results) if (!result.ok) console.error(`apple push not delivered [${result.status}] ${result.reason}`);
  // Sign again only when Apple says the signed token itself is stale or wrong. Any other refusal, such as a key made
  // for the wrong environment, is not cured by signing again, and Apple blocks tokens renewed too often.
  if (results.some((result) => result.status === 403 && (result.reason === "ExpiredProviderToken" || result.reason === "InvalidProviderToken"))) signed = null;
  return { ok: true, configured, results };
}
