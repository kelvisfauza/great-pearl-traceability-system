import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { StaffHomeOutput } from "@/lib/api-schemas/staff-home";
import type { ActionRow } from "@/lib/navigationActionCounts";
import { giftCounts } from "@/lib/christmas-gifts.server";
import { balanceCheckStatus, requireActiveStaff } from "@/lib/staff-home.server";
import { myPhoto } from "@/lib/staff-photos.server";
import { approvalQueues, requestStage } from "@/lib/staffHome";

const PENDING_FILTER =
  "status.ilike.pending%,status.ilike.admin approved,status.ilike.admin_approved,status.ilike.finance approved,and(status.ilike.approved,payout_status.eq.failed)";

// The phone home screen: what waits for this person's decision and their own requests in progress.
// The wallet has its own operations, because looking at the balance follows the balance-check rule.
export const Route = createFileRoute("/api/public/staff-home")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getStaffHome",
        output: StaffHomeOutput,
        handler: async ({ supabase, userId }) => {
          const employee = await requireActiveStaff(supabase, userId);

          const [photo, admin, finance, balanceCheck, christmasGifts, mine] = await Promise.all([
            myPhoto(supabase, userId),
            supabase.rpc("is_current_user_admin"),
            supabase.rpc("can_approve_finance"),
            balanceCheckStatus(supabase),
            giftCounts(supabase, userId),
            supabase
              .from("approval_requests")
              .select("id, type, title, amount, status, created_at")
              .eq("requestedby", employee.email)
              .or("status.ilike.pending%,status.ilike.admin approved,status.ilike.admin_approved")
              .order("created_at", { ascending: false })
              .limit(10),
          ]);
          if (admin.error) throw admin.error;
          if (finance.error) throw finance.error;
          if (mine.error) throw mine.error;
          const who = { isAdmin: admin.data === true, canApproveFinance: finance.data === true };

          let queues: ReturnType<typeof approvalQueues> = [];
          if (who.isAdmin || who.canApproveFinance) {
            // A failed read is an error, never a queue that looks empty.
            const requests: ActionRow[] = [];
            for (let start = 0; ; start += 1000) {
              const { data, error } = await supabase
                .from("approval_requests")
                .select("id, status, type, title, payout_status, leave_end_date:details->>end_date")
                .or(PENDING_FILTER)
                .order("id")
                .range(start, start + 999);
              if (error) throw error;
              for (const row of data ?? []) {
                const { leave_end_date, ...rest } = row as typeof row & { leave_end_date: string | null };
                requests.push({ ...rest, details: { end_date: leave_end_date } });
              }
              if ((data ?? []).length < 1000) break;
            }
            const providers = await supabase
              .from("provider_submission_requests")
              .select("id, status, request_type, meal_correction_pending")
              .in("status", ["pending", "awaiting_finance"]);
            if (providers.error) throw providers.error;

            const head = { count: "exact", head: true } as const;
            const [loans, instant, edits, deletions, prices] = who.isAdmin
              ? await Promise.all([
                  supabase.from("loans").select("id", head).eq("status", "pending_admin"),
                  supabase
                    .from("instant_withdrawals")
                    .select("id", head)
                    .eq("payout_status", "pending_approval")
                    .eq("payment_provider", "gosente"),
                  supabase.from("edit_requests").select("id", head).eq("status", "pending"),
                  supabase.from("deletion_requests").select("id", head).eq("status", "pending"),
                  supabase.from("price_approval_requests").select("id", head).eq("status", "pending"),
                ])
              : [null, null, null, null, null];
            for (const result of [loans, instant, edits, deletions, prices]) {
              if (result?.error) throw result.error;
            }

            const today = new Intl.DateTimeFormat("en-CA", {
              timeZone: "Africa/Kampala",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date());
            queues = approvalQueues(
              who,
              {
                requests,
                providers: (providers.data ?? []) as ActionRow[],
                loans: loans?.count ?? 0,
                instant: instant?.count ?? 0,
                edits: edits?.count ?? 0,
                deletions: deletions?.count ?? 0,
                prices: prices?.count ?? 0,
              },
              today,
            );
          }

          return {
            staff: { name: employee.name || employee.email, department: employee.department ?? null, photo },
            balanceCheck,
            approvalQueues: queues,
            christmasGifts,
            myRequests: (mine.data ?? []).flatMap((row) => {
              const stage = requestStage(row.status);
              if (!stage) return [];
              const amount = Number(row.amount);
              return [
                {
                  id: row.id,
                  title: row.title || row.type || "Request",
                  amount: Number.isFinite(amount) && amount > 0 ? amount : null,
                  stage,
                  createdAt: new Date(row.created_at).toISOString(),
                  withdrawal: (row.type ?? "").toLowerCase().includes("withdraw"),
                },
              ];
            }),
          };
        },
      }),
    ),
  },
});
