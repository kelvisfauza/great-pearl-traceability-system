// Server-only helpers for the phone app's sign-in operations.

/** The email inside the caller's access token. The route helper has already verified the token. */
export function tokenEmail(request: Request): string | null {
  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const padded = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const claims = JSON.parse(atob(padded)) as { email?: unknown };
    return typeof claims.email === "string" && claims.email ? claims.email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Calls one of the existing staff services as the signed-in caller, so the service applies its own checks
 * (signed-in staff only, own account only). Never throws: a failure answers `{ ok: false }`.
 */
export async function callStaffService(
  request: Request,
  service: "send-email-verification" | "send-transactional-email",
  body: Record<string, unknown>,
  timeoutMs = 25000,
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const authorization = request.headers.get("Authorization");
  if (!url || !key || !authorization) return { ok: false, data: {} };
  try {
    const response = await fetch(`${url}/functions/v1/${service}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authorization, apikey: key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = text ? JSON.parse(text) : {};
      if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
    } catch {
      // A non-JSON answer is treated as a failure below.
    }
    return { ok: response.ok, data };
  } catch (error) {
    console.error(`[staff-session] ${service} call failed`, error);
    return { ok: false, data: {} };
  }
}
