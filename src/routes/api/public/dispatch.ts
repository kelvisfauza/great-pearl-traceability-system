import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { DispatchDeskOutput } from "@/lib/api-schemas/dispatch";
import { dispatchDesk, requireDispatchStaff } from "@/lib/dispatch.server";

// The phone's Dispatch screen: clearance and delivery notes, monitoring forms and comparison reports.
export const Route = createFileRoute("/api/public/dispatch")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDispatchDesk",
        output: DispatchDeskOutput,
        handler: async ({ supabase, userId }) =>
          dispatchDesk(supabase, await requireDispatchStaff(supabase, userId)),
      }),
    ),
  },
});
