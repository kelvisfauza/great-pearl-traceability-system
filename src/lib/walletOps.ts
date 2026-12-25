// The rules the phone's Wallet Operations screen repeats before it asks the admin-wallet-operation service, which
// stays the one place that decides and moves money. Change that service and this file together.
import { withdrawalServiceCharge } from "./withdrawalServiceCharge";

export type WalletOpKind = "credit" | "debit" | "transfer" | "withdraw";
/** now: run at once (Super Admin). second_admin: another administrator approves. owner_code: the wallet owner reads out a texted code. */
export type WalletOpConfirm = "now" | "second_admin" | "owner_code";
export type WalletOpState = "done" | "waiting" | "unknown" | "refused";

// The same people the service lets run an operation at once, besides anyone whose role is Super Admin.
const RUN_NOW_EMAILS = ["fauzakusa@greatpearlcoffee.com", "kelvifauza@gmail.com", "nickscott@greatpearlcoffee.com"];
export const canRunNow = (role: string | null | undefined, email: string | null | undefined) => role === "Super Admin" || RUN_NOW_EMAILS.includes((email ?? "").trim().toLowerCase());

/** The service charge a withdrawal adds on top of the amount; the other operations carry none. */
export const walletOpFee = (kind: WalletOpKind, amount: number) => (kind === "withdraw" ? withdrawalServiceCharge(amount) : 0);

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Why an operation cannot be sent, in the administrator's words; null when it can. */
export function walletOpProblem(entry: {
  kind: WalletOpKind;
  amount: number;
  reason: string;
  confirm: WalletOpConfirm;
  staffEmail: string | null;
  staffPhone: string | null;
  toEmail?: string | null;
  myEmail: string;
  canNow: boolean;
}): string | null {
  if (!entry.staffEmail) return "This person has no account email saved, so their wallet cannot be reached.";
  if (!Number.isInteger(entry.amount) || entry.amount <= 0) return "Enter the amount in whole shillings.";
  if (entry.reason.trim().length < 3) return "Write the reason. It is kept with your name.";
  if (entry.kind === "transfer") {
    if (!entry.toEmail) return "Choose who receives the money.";
    if (same(entry.toEmail, entry.staffEmail)) return "Choose a different person to receive the money.";
  }
  if (entry.kind === "withdraw" && !entry.staffPhone?.trim()) return "This person has no phone number saved, so a withdrawal cannot be recorded for them.";
  if (entry.confirm === "owner_code" && !entry.staffPhone?.trim()) return "This person has no phone number saved, so a code cannot be texted to them.";
  if (entry.confirm === "now" && !entry.canNow) return "Only the Super Admin can run an operation at once.";
  // Nobody puts money into their own wallet without another administrator.
  const intoOwnWallet = (entry.kind === "credit" && same(entry.staffEmail, entry.myEmail)) || (entry.kind === "transfer" && same(entry.toEmail, entry.myEmail));
  if (intoOwnWallet && entry.confirm !== "second_admin") return "Money into your own wallet needs another administrator's approval.";
  return null;
}

/** What the signed-in administrator may do with a saved operation. */
export function walletOpRights(op: { status: string; confirm: string; mine: boolean }, canNow: boolean): { approve: boolean; code: boolean; reject: boolean } {
  const pending = op.status === "pending";
  return {
    // Another administrator approves; the Super Admin may also finish one they started.
    approve: pending && (canNow ? op.confirm === "second_admin" || op.confirm === "instant" : op.confirm === "second_admin" && !op.mine),
    code: pending && op.confirm === "user_otp",
    reject: pending || op.status === "awaiting_finance",
  };
}

/** A refusal in plain words, without the payment service's own wording. */
export function walletOpRefusal(error: unknown): string {
  const text = typeof error === "string" ? error.trim() : "";
  if (!text) return "That could not be done. Check the list before trying again.";
  if (/payout failed/i.test(text)) return "The payout was refused, so no money was sent and what was taken went back to the wallet.";
  if (/^Insufficient funds/i.test(text)) return "The wallet does not hold enough for this. Lower the amount, or allow overdraft.";
  return text.replace(/\s+/g, " ").slice(0, 200);
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

/**
 * Reads the service's answer. Only a stated refusal is a refusal: an answer that never arrived, or a payout whose
 * result is not known, is "unknown", so nobody is invited to send the same money twice.
 */
export function readWalletOpAnswer(reply: unknown, step: "create" | "run" | "approve" | "code" | "reject"): { state: WalletOpState; message: string } {
  const answer = record(reply);
  if (answer["ok"] === true) {
    if (step === "reject") {
      const back = Math.round(Number(answer["refunded"]) || 0);
      return { state: "done", message: back > 0 ? `Rejected. UGX ${back.toLocaleString("en-US")} went back to the wallet.` : "Rejected. Nothing was taken from the wallet." };
    }
    if (step === "create") return { state: "waiting", message: answer["confirmation_method"] === "user_otp" ? "A code was texted to the wallet owner. Ask them for it and enter it here." : "Saved. Another administrator has to approve it." };
    if (answer["awaiting_finance"] === true) return { state: "waiting", message: "Approved. Finance now releases it." };
    return { state: "done", message: answer["warning"] ? "Done, but a follow-up step failed and was noted for review." : "Done. The wallet owner has been told." };
  }
  if (answer["ok"] === false && answer["payout_status"] !== "uncertain") return { state: "refused", message: walletOpRefusal(answer["error"]) };
  if (answer["payout_status"] === "uncertain") return { state: "unknown", message: "We could not tell whether the payout went through. The money stays held from the wallet while it is checked. Do not send it again." };
  return { state: "unknown", message: step === "create" ? "We could not tell whether this was saved. Check the list before sending it again." : "We could not tell whether this went through. Check the list before trying again." };
}

const STATUS_WORDS: Record<string, string> = {
  pending: "Waiting",
  approved: "Being done",
  awaiting_finance: "With Finance",
  completed: "Done",
  rejected: "Rejected",
  cancelled: "Cancelled",
  failed: "Failed",
  uncertain: "Being checked",
};
export const walletOpStatusWords = (status: string) => STATUS_WORDS[status] ?? "Other";
