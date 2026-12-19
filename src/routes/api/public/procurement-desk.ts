import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ProcurementDeskOutput } from "@/lib/api-schemas/procurement";
import { procurementDesk, requireProcurementStaff } from "@/lib/procurement-desk.server";

// The phone Procurement screen: this week's purchases, the reference prices and the follow-up list. Reads run
// as the caller, and staff without Procurement access are refused outright rather than shown an empty desk.
export const Route = createFileRoute("/api/public/procurement-desk")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProcurementDesk",
        output: ProcurementDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireProcurementStaff(supabase, userId);
          return procurementDesk(supabase);
        },
      }),
    ),
  },
});
