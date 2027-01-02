import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ApprovalTrackerOutput } from "@/lib/api-schemas/approval-tracker";
import { approverOf, listApprovalTracker } from "@/lib/phone-approvals.server";
import { requireActiveStaff } from "@/lib/staff-home.server";

// The requests the caller approved and where each has reached since. Read as the caller; nothing is changed.
export const Route = createFileRoute("/api/public/approval-tracker")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyApprovalTracker",
        output: ApprovalTrackerOutput,
        handler: async ({ supabase, userId }) => {
          const staff = await requireActiveStaff(supabase, userId);
          return listApprovalTracker(supabase, await approverOf(supabase, staff));
        },
      }),
    ),
  },
});
