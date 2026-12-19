import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ApplyLeaveInput, ApplyLeaveOutput, LeaveDeskOutput } from "@/lib/api-schemas/leave";
import { applyLeave, leaveDesk } from "@/lib/leave.server";

// Apply for Leave on the phone: the caller's own leave requests, and sending a new one for approval.
export const Route = createFileRoute("/api/public/leave")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getMyLeave", output: LeaveDeskOutput, handler: async ({ supabase, userId }) => leaveDesk(supabase, userId) }),
      apiPost({ name: "applyForLeave", input: ApplyLeaveInput, output: ApplyLeaveOutput, handler: async ({ supabase, userId, input }) => applyLeave(supabase, userId, input) }),
    ),
  },
});
