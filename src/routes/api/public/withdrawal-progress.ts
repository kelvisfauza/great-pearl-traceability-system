import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { WithdrawalProgressOutput } from "@/lib/api-schemas/withdrawal-progress";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { isWithdrawalRequest } from "@/lib/withdrawalApprovalRules";
import { withdrawalInProgress, withdrawalProgress } from "@/lib/withdrawalProgress";

const RECENT_DAYS = 14;

// The caller's own withdrawal requests with the approval stage each has reached. Read as the caller, so the
// request records' own rule (a person sees their own requests) decides what comes back; nothing is changed.
export const Route = createFileRoute("/api/public/withdrawal-progress")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyWithdrawals",
        output: WithdrawalProgressOutput,
        handler: async ({ supabase, userId }) => {
          const employee = await requireActiveStaff(supabase, userId);
          const { data, error } = await supabase
            .from("approval_requests")
            .select(
              "id, type, status, amount, created_at, details, admin_approved_at, admin_approved_by, admin_approved_2_at, admin_approved_2_by, requires_three_approvals, finance_approved_at, finance_approved_by, payout_status, payout_provider, payout_completed_at, rejection_reason, rejection_comments, disbursement_method, disbursement_phone",
            )
            .ilike("requestedby", employee.email.replace(/[\\%_]/g, "\\$&"))
            .ilike("type", "%withdraw%")
            .order("created_at", { ascending: false })
            .limit(40);
          if (error) throw error;

          const since = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
          const withdrawals = (data ?? []).flatMap((row) => {
            if (!isWithdrawalRequest(row.type, row.details)) return [];
            const asked = new Date(row.created_at);
            if (Number.isNaN(asked.getTime())) return [];
            const progress = withdrawalProgress(row);
            // Finished requests stay for two weeks; one still moving stays until it is finished.
            if (!withdrawalInProgress(progress) && asked.getTime() < since) return [];
            const details = (row.details ?? {}) as { ref?: unknown };
            return [
              {
                id: row.id,
                reference: typeof details.ref === "string" && details.ref.trim() ? details.ref.trim() : null,
                amount: Number(row.amount) || 0,
                phone: row.disbursement_phone?.trim() || null,
                requestedAt: asked.toISOString(),
                ...progress,
              },
            ];
          });
          // Requests still moving come first, each group newest first.
          withdrawals.sort((a, b) => Number(withdrawalInProgress(b)) - Number(withdrawalInProgress(a)));
          return { withdrawals };
        },
      }),
    ),
  },
});
