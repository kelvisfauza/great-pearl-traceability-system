import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DecideApprovalInput, DecideApprovalOutput, PendingApprovalsOutput } from "@/lib/api-schemas/approvals";
import { approverOf, decidePendingApproval, listPendingApprovals } from "@/lib/phone-approvals.server";
import { requireActiveStaff } from "@/lib/staff-home.server";

// The phone's approval list and decisions. Who may see or decide what is settled by the existing access
// rules and the shared decision checks in the database, never by the phone.
export const Route = createFileRoute("/api/public/approvals")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPendingApprovals",
        output: PendingApprovalsOutput,
        handler: async ({ supabase, userId }) => {
          const staff = await requireActiveStaff(supabase, userId);
          return listPendingApprovals(supabase, await approverOf(supabase, staff));
        },
      }),
      apiPost({
        name: "decidePendingApproval",
        input: DecideApprovalInput,
        output: DecideApprovalOutput,
        handler: async ({ input, supabase, userId }) => {
          const staff = await requireActiveStaff(supabase, userId);
          return decidePendingApproval(supabase, await approverOf(supabase, staff), input);
        },
      }),
    ),
  },
});
