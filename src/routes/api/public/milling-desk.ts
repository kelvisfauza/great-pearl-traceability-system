import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MillingDeskOutput } from "@/lib/api-schemas/milling";
import { millingDesk, requireMillingStaff } from "@/lib/milling-desk.server";

// The phone Milling screen: this month's hulling figures, customers' balances and the newest hulling records.
// View-only; staff without Milling access are refused outright rather than shown an empty mill.
export const Route = createFileRoute("/api/public/milling-desk")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMillingDesk",
        output: MillingDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireMillingStaff(supabase, userId);
          return millingDesk(supabase);
        },
      }),
    ),
  },
});
