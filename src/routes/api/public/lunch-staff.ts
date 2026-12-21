import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  LunchAnswer,
  LunchStaffOutput,
  RejectLunchListInput,
} from "@/lib/api-schemas/lunch";
import { lunchStaff, rejectLunchList } from "@/lib/lunch.server";

// The staff an administrator can tick for lunch, and rejecting a list that is still waiting.
export const Route = createFileRoute("/api/public/lunch-staff")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listLunchStaff",
        output: LunchStaffOutput,
        handler: async ({ supabase, userId }) => lunchStaff(supabase, userId),
      }),
      apiPost({
        name: "rejectLunchList",
        input: RejectLunchListInput,
        output: LunchAnswer,
        handler: async ({ supabase, userId, input }) =>
          rejectLunchList(supabase, userId, input.id, input.reason),
      }),
    ),
  },
});
