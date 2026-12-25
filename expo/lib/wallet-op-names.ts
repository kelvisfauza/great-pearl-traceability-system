// The words the Wallet operations screens use for an operation's kind and where it stands.
const KINDS: Record<string, string> = { credit: "Credit", debit: "Debit", transfer: "Transfer", withdraw: "Withdrawal" };
const STATUSES: Record<string, string> = {
  pending: "Waiting",
  approved: "Being done",
  awaiting_finance: "With Finance",
  completed: "Done",
  rejected: "Rejected",
  cancelled: "Cancelled",
  failed: "Failed",
  uncertain: "Being checked",
};
export const kindName = (kind: string) => KINDS[kind] ?? "Other";
export const statusName = (status: string) => STATUSES[status] ?? "Other";
