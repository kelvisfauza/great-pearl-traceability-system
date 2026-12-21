// Lunch allowance rules shared by the phone's operations: what a list needs before it is saved, who may
// release or reject it, and the words for each state. The database routines stay the final check.
export const LUNCH_STANDARD = 3000;
export const LUNCH_MIN = 500;
export const LUNCH_MAX = 100_000;

/** What GosentePay charges the company for one payout to a phone. */
export function lunchPhoneFee(amount: number): number {
  return amount > 60_000 ? 2200 : 1600;
}

/** A phone number as the list saves it: digits only. */
export const lunchPhone = (raw: string | null | undefined) =>
  (raw ?? "").replace(/[^0-9]/g, "");

export interface LunchEntry {
  date: string;
  amount: number;
  people: { name: string; phone: string }[];
}

/** Why a new list cannot be saved, or null when it can. */
export function lunchListProblem(entry: LunchEntry): string | null {
  const day = new Date(`${entry.date}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
    Number.isNaN(day.getTime()) ||
    day.toISOString().slice(0, 10) !== entry.date
  ) {
    return "Enter the lunch date as YYYY-MM-DD.";
  }
  if (
    !Number.isInteger(entry.amount) ||
    entry.amount < LUNCH_MIN ||
    entry.amount > LUNCH_MAX
  ) {
    return "The amount per person must be between UGX 500 and UGX 100,000, in whole shillings.";
  }
  if (entry.people.length === 0) return "Tick at least one person.";
  const names = new Set<string>();
  for (const person of entry.people) {
    if (lunchPhone(person.phone).length < 9)
      return `${person.name} has no valid phone number. Enter one or untick them.`;
    if (names.has(person.name)) return `${person.name} is on the list twice.`;
    names.add(person.name);
  }
  return null;
}

const STATES: Record<string, string> = {
  pending_admin: "Waiting for Admin",
  pending_finance: "Waiting for Finance",
  releasing: "Sending",
  completed: "Sent",
  partial: "Partly sent",
  failed: "Failed",
  rejected: "Rejected",
};
export const lunchState = (status: string | null | undefined) =>
  STATES[status ?? ""] ?? (status || "Unknown");

const PERSON_STATES: Record<string, string> = {
  pending: "Not sent yet",
  sent: "Sent",
  failed: "Failed",
  uncertain: "Check with GosentePay",
};
export const lunchPersonState = (status: string | null | undefined) =>
  PERSON_STATES[status ?? ""] ?? (status || "Unknown");

export interface LunchListFacts {
  status: string | null;
  createdBy: string | null;
  approvedBy: string | null;
  people: number;
}

const same = (a: string | null | undefined, b: string) =>
  !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/** What this person may do with a list. Finance release needs someone who neither created nor approved it. */
export function lunchActions(
  list: LunchListFacts,
  me: string,
  finance: boolean,
): { canRelease: boolean; canReject: boolean; note: string | null } {
  if (!finance) return { canRelease: false, canReject: false, note: null };
  const waiting =
    list.status === "pending_admin" || list.status === "pending_finance";
  if (list.status !== "pending_finance")
    return {
      canRelease: false,
      canReject: waiting,
      note:
        list.status === "pending_admin"
          ? "This list is waiting for another Admin on the website."
          : null,
    };
  if (same(list.createdBy, me) || same(list.approvedBy, me)) {
    return {
      canRelease: false,
      canReject: true,
      note: "A separate Finance person must release this list.",
    };
  }
  if (list.people === 0)
    return {
      canRelease: false,
      canReject: true,
      note: "Nobody is on this list.",
    };
  return { canRelease: true, canReject: true, note: null };
}

export type LunchMode = "phone" | "wallet";

/** What to tell Finance after a release. No answer is never reported as a failure, so nothing is sent twice. */
export function lunchReleaseLine(
  answer: {
    ok: boolean;
    sent?: number;
    failed?: number;
    error?: string;
  } | null,
): { ok: boolean; message: string } {
  if (!answer) {
    return {
      ok: false,
      message:
        "We could not tell whether the lunch money was sent. Open the list and check each person before doing anything else; do not release it again.",
    };
  }
  if (!answer.ok)
    return {
      ok: false,
      message:
        answer.error && !answer.error.trim().startsWith("{")
          ? answer.error
          : "The lunch money was not released.",
    };
  const sent = answer.sent ?? 0;
  const failed = answer.failed ?? 0;
  const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
  if (failed === 0)
    return { ok: true, message: `Lunch money sent to ${people(sent)}.` };
  return {
    ok: true,
    message: `Sent to ${people(sent)}; ${people(failed)} not sent. Open the list to see who.`,
  };
}

const PER_DIEM_STATES = (status: string, approved: boolean) =>
  status === "draft"
    ? "Not handed in"
    : status === "pending"
      ? approved
        ? "Approved, waiting for Finance"
        : "Waiting for Admin"
      : status === "rejected"
        ? "Rejected"
        : status === "awarded"
          ? "Paid to wallet"
          : status;
/** The state of a per diem request in the website's words. */
export const perDiemState = (
  status: string | null | undefined,
  approvedAt: string | null | undefined,
) => PER_DIEM_STATES(status ?? "", !!approvedAt);
