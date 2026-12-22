// Rules for the phone home screen, kept beside the website's own queue rules so both count the same way.
import { requestActionCounts, statusKey, type ActionRow } from "./navigationActionCounts";
import { getSpecificWithdrawalLabel } from "./transactionLabel";

const WITH_ADMIN = new Set(["pending", "pending_admin", "pending_admin_approval", "pending_admin_2", "pending_admin_3", "pending_approval"]);
const WITH_FINANCE = new Set(["pending_finance", "admin_approved"]);

/** Where one of the person's own requests is waiting, or null when it is no longer in progress. */
export function requestStage(status: string | null | undefined): "With Admin" | "With Finance" | null {
  const key = statusKey(status);
  if (WITH_ADMIN.has(key)) return "With Admin";
  if (WITH_FINANCE.has(key)) return "With Finance";
  return null;
}

export interface QueueCounts {
  requests: ActionRow[];
  providers: ActionRow[];
  loans: number;
  instant: number;
  edits: number;
  deletions: number;
  /** Buying-price requests waiting for an administrator. */
  prices?: number;
}

export interface ApprovalQueue {
  key: string;
  label: string;
  count: number;
}

/**
 * The queues waiting for this person's decision. Admins see the same queues the website counts beside
 * Approvals; Finance approvers see the Finance stage. Staff who approve nothing get an empty list.
 */
export function approvalQueues(
  who: { isAdmin: boolean; canApproveFinance: boolean },
  counts: QueueCounts,
  today: string,
): ApprovalQueue[] {
  if (!who.isAdmin && !who.canApproveFinance) return [];
  const calculated = requestActionCounts(counts.requests, counts.providers, [], today);
  const queues: ApprovalQueue[] = [];
  if (who.isAdmin) {
    queues.push(
      { key: "approvals", label: "Requests awaiting Admin approval", count: calculated.approvals },
      { key: "loans", label: "Loans awaiting review", count: counts.loans },
      { key: "instant", label: "Instant withdrawals awaiting approval", count: counts.instant },
      { key: "edits", label: "Edit requests", count: counts.edits },
      { key: "deletions", label: "Deletion requests", count: counts.deletions },
      { key: "leave", label: "Leave requests", count: calculated.leave },
      { key: "prices", label: "Buying prices awaiting approval", count: counts.prices ?? 0 },
    );
  }
  if (who.canApproveFinance) {
    queues.push({ key: "finance", label: "Requests awaiting Finance approval", count: calculated.finance });
  }
  return queues;
}

/** A plain name for one wallet movement: its saved description, else a specific label, else its type. */
export function transactionTitle(entry: {
  entry_type: string;
  amount?: number | string;
  metadata?: unknown;
  reference?: string | null;
}): string {
  let meta: unknown = entry.metadata;
  if (typeof meta === "string") {
    try {
      meta = JSON.parse(meta);
    } catch {
      meta = null;
    }
  }
  const description =
    meta && typeof meta === "object" ? (meta as Record<string, unknown>)["description"] : undefined;
  if (typeof description === "string" && description.trim()) return description.trim();
  const specific = getSpecificWithdrawalLabel(entry);
  if (specific) return specific;
  const words = entry.entry_type.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
