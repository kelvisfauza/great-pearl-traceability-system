// Finance switch (owner, 2 Jan 2027): a payout the payment company refused for a company-side reason pauses
// new withdrawal requests until it is paid or 12 hours pass; payouts go to whichever company has the money;
// a payout waiting for approval on Yo Payments is assigned to one administrator. Rules only: nothing here
// sends money. An unclear answer is never a refusal and is never retried.
export const SWITCH_WAIT_HOURS = 12;
export const YO_PAYOUT_FEE_ROOM = 500;          // Yo takes about UGX 300 per payout; keep a little room
export const YO_BALANCE_MAX_AGE_MS = 3 * 3600_000; // an older Yo reading is not trusted for routing

/** Refused because of our own payout account (no money, address not allowed), not because of the recipient. */
export function isCompanySideRefusal(message: string | null | undefined): boolean {
  const m = String(message || "");
  if (/uncertain|restoration failed/i.test(m)) return false;
  return /insufficient\s*(wallet\s*)?(balance|float|funds)|insufficientBalance|not enough (balance|money|float)|IP address is not permitted|not permitted to carry out transactions/i.test(m);
}

export type Network = "MTN" | "AIRTEL";
export function phoneNetwork(phone: string | null | undefined): Network | null {
  const digits = String(phone || "").replace(/\D/g, "");
  const local = digits.startsWith("256") ? "0" + digits.slice(3) : digits;
  if (/^0(77|78|76|79|39)/.test(local)) return "MTN";
  if (/^0(70|75|74|20)/.test(local)) return "AIRTEL";
  return null;
}

const YO_WALLET: Record<Network, string> = { MTN: "UGX-MTNMM", AIRTEL: "UGX-WTLMM" };
/** Mobile money Yo holds for this phone's network, or null when it is not known or the reading is old. */
export function yoMoneyFor(phone: string | null | undefined, balances: Array<{ currency?: string; balance?: number }> | null | undefined, readAtMs: number | null, nowMs: number): number | null {
  const network = phoneNetwork(phone);
  if (!network || !Array.isArray(balances) || readAtMs === null || nowMs - readAtMs > YO_BALANCE_MAX_AGE_MS) return null;
  const wallet = balances.find((b) => String(b?.currency || "").toUpperCase() === YO_WALLET[network]);
  const n = Number(wallet?.balance);
  return wallet && Number.isFinite(n) ? n : null;
}

export interface RouteInput {
  amount: number;
  gosenteEnabled: boolean; gosenteBalance: number; gosenteFee: number; gosenteMax: number;
  yoEnabled: boolean; yoBalance: number | null; yoMax: number;
}
/** GosentePay first; Yo only when GosentePay is short and Yo is known to hold enough; null = wait for funding. */
export function pickPayoutProvider(i: RouteInput): "gosente" | "yo" | null {
  if (!(i.amount > 0)) return null;
  if (i.gosenteEnabled && i.amount <= i.gosenteMax && i.gosenteBalance >= i.amount + i.gosenteFee) return "gosente";
  if (i.yoEnabled && i.yoBalance !== null && i.amount <= i.yoMax && i.yoBalance >= i.amount + YO_PAYOUT_FEE_ROOM) return "yo";
  return null;
}

export interface Approver { email: string; name: string; phone: string }
/** The administrator asked least recently; never the person being paid. `recent` is newest first. */
export function pickYoApprover(admins: Array<{ email?: string | null; name?: string | null; phone?: string | null }>, recent: string[], excludeEmail: string | null | undefined): Approver | null {
  const skip = String(excludeEmail || "").toLowerCase();
  const order = recent.map((e) => String(e || "").toLowerCase());
  const able = admins
    .map((a) => ({ email: String(a.email || "").toLowerCase(), name: String(a.name || "").trim(), phone: String(a.phone || "").replace(/\D/g, "") }))
    .filter((a) => a.email && a.name && a.phone.length >= 9 && a.email !== skip);
  if (!able.length) return null;
  // Not asked recently sorts first; otherwise the one asked longest ago.
  const rank = (email: string) => { const at = order.indexOf(email); return at === -1 ? Number.MAX_SAFE_INTEGER : at; };
  able.sort((a, b) => rank(b.email) - rank(a.email) || a.email.localeCompare(b.email));
  return able[0]!;
}

export interface SwitchWait { state: "waiting"; since: string; expires_at: string; provider: string; reason: string; attempts: number }
/** The waiting record for a refused payout. The 12 hours run from the first refusal, not from each retry. */
export function switchWait(existing: Record<string, unknown> | null | undefined, provider: string, reason: string, nowMs: number): SwitchWait {
  const keep = existing && existing["state"] === "waiting" && Number.isFinite(Date.parse(String(existing["since"] || ""))) && Number.isFinite(Date.parse(String(existing["expires_at"] || "")));
  const since = keep ? String(existing!["since"]) : new Date(nowMs).toISOString();
  const expires_at = keep ? String(existing!["expires_at"]) : new Date(nowMs + SWITCH_WAIT_HOURS * 3600_000).toISOString();
  return { state: "waiting", since, expires_at, provider, reason: reason.slice(0, 200), attempts: (keep ? Number(existing!["attempts"]) || 0 : 0) + 1 };
}
export const switchExpired = (wait: Record<string, unknown> | null | undefined, nowMs: number) =>
  !!wait && wait["state"] === "waiting" && nowMs >= (Date.parse(String(wait["expires_at"] || "")) || 0);

/** Yo's latest saved mobile money reading (from the hourly balance read); never asks Yo itself. */
export async function readYoBalances(db: any): Promise<{ balances: Array<{ currency?: string; balance?: number }> | null; readAtMs: number | null }> {
  const { data, error } = await db.from("treasury_pool_entries").select("metadata, created_at").like("reference", "YO-SYNC-%").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return { balances: null, readAtMs: null };
  const at = Date.parse(String(data.created_at || ""));
  return { balances: (data.metadata as any)?.yo_balances ?? null, readAtMs: Number.isFinite(at) ? at : null };
}
