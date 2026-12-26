// The app server's own call to the message services (texts and emails). Those services do not accept the
// server's database key as an identity, so the call carries the database's private pass instead, which only
// the server can read (server_edge_headers). Used where there is no signed-in caller to send as, and where the
// message is written by the server, never by the person.
export interface EdgeAnswer {
  ok: boolean;
  status: number;
  data: Record<string, unknown> | null;
}

export async function trustedInvoke(name: "send-sms" | "send-transactional-email", body: Record<string, unknown>): Promise<EdgeAnswer> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return { ok: false, status: 0, data: null };
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pass = await (supabaseAdmin as unknown as { rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc("server_edge_headers");
    const secret = (pass.data as Record<string, unknown> | null)?.["x-internal-secret"];
    if (pass.error || typeof secret !== "string" || !secret) {
      console.error(`${name}: the server pass could not be read:`, pass.error?.message ?? "empty");
      return { ok: false, status: 0, data: null };
    }
    const answer = await fetch(`${url}/functions/v1/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, "x-internal-secret": secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const data = (await answer.json().catch(() => null)) as Record<string, unknown> | null;
    if (!answer.ok) console.error(`${name} answered ${answer.status}:`, typeof data?.["error"] === "string" ? data["error"] : "no reason given");
    return { ok: answer.ok, status: answer.status, data };
  } catch (failure) {
    console.error(`${name} could not be reached:`, failure instanceof Error ? failure.message : "unknown");
    return { ok: false, status: 0, data: null };
  }
}

/** Whether a text was accepted for sending. */
export async function trustedText(phone: string, message: string, userName: string, messageType: "verification" | "account_creation"): Promise<boolean> {
  const sent = await trustedInvoke("send-sms", { phone, message, userName, messageType });
  return sent.ok && sent.data?.["ok"] !== false && sent.data?.["success"] !== false;
}
