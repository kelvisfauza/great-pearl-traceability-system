// Leave request rules shared by the phone's server; the website's Apply for Leave form saves the same request.
export const LEAVE_TYPES = ["Annual Leave", "Sick Leave", "Maternity Leave", "Paternity Leave", "Compassionate Leave", "Study Leave", "Unpaid Leave"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const stamp = (day: string): number | null => {
  if (!DAY.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day ? null : at;
};

/** Calendar days from the first day to the last, both counted, as the website counts them. */
export function leaveDays(start: string, end: string): number | null {
  const from = stamp(start);
  const to = stamp(end);
  if (from === null || to === null || to < from) return null;
  return Math.round((to - from) / 86_400_000) + 1;
}

/** Why a leave request cannot be sent, or nothing when it can. */
export function leaveProblem(entry: { type: string; start: string; end: string }): string | null {
  if (!(LEAVE_TYPES as readonly string[]).includes(entry.type)) return "Choose the type of leave.";
  if (stamp(entry.start) === null) return "Enter the first day as YYYY-MM-DD, for example 2026-12-24.";
  if (stamp(entry.end) === null) return "Enter the last day as YYYY-MM-DD, for example 2026-12-28.";
  if (leaveDays(entry.start, entry.end) === null) return "The last day cannot be before the first day.";
  return null;
}

/** Whether a saved request is still waiting for a decision. */
export const leaveIsWaiting = (status: string | null | undefined) => (status ?? "").toLowerCase().includes("pending");

/** The words staff read for a saved request's status. */
export function leaveStateLabel(status: string | null | undefined): string {
  const s = (status ?? "").trim().toLowerCase();
  if (s === "pending admin") return "Waiting for Admin";
  if (s.includes("pending")) return "Waiting for approval";
  if (s === "approved") return "Approved";
  if (s === "rejected" || s === "declined") return "Rejected";
  if (s === "expired") return "Expired";
  return (status ?? "").trim() || "Sent";
}
