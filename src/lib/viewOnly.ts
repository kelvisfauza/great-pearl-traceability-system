// A view-only sign-in (the account the app stores' reviewers use) may open four screens and change nothing.
// The mark sits in the sign-in token (app_metadata.view_only), which only an administrator tool can set.

/** Everything a view-only sign-in may call. Anything not listed here is refused before it runs. */
export const VIEW_ONLY_OPERATIONS: ReadonlySet<string> = new Set([
  "POST /api/public/staff-session",
  "GET /api/public/dashboard",
  "GET /api/public/inventory-stock",
  "GET /api/public/inventory-batch",
  "GET /api/public/quality-desk",
  "GET /api/public/store-deliveries",
  "GET /api/public/version",
]);

/** True when the token in this Authorization header carries the view-only mark. */
export function tokenIsViewOnly(authorization: string | null | undefined): boolean {
  const token = (authorization ?? "").replace(/^Bearer\s+/i, "").trim();
  const payload = token.split(".")[1];
  if (!payload) return false;
  try {
    const padded = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const claims = JSON.parse(atob(padded)) as { app_metadata?: { view_only?: unknown } | null };
    return claims.app_metadata?.view_only === true;
  } catch {
    return false;
  }
}

/**
 * True when a request must be refused because it comes from a view-only sign-in and is not on the list.
 * It only ever refuses, so it can run before the token is verified: a forged token gains nothing here.
 */
export function viewOnlyRefused(method: string, pathname: string, authorization: string | null | undefined): boolean {
  if (method.toUpperCase() === "OPTIONS") return false;
  if (!tokenIsViewOnly(authorization)) return false;
  return !VIEW_ONLY_OPERATIONS.has(`${method.toUpperCase()} ${pathname.replace(/\/+$/, "")}`);
}

/** For a handler, after the route helper has verified the token. */
export function viewOnlyRequest(request: Request): boolean {
  return tokenIsViewOnly(request.headers.get("Authorization"));
}
