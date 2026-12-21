import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { SalesDeskInput, SalesDeskOutput } from "@/lib/api-schemas/sales";
import { requireSalesStaff, salesDesk } from "@/lib/sales.server";

// The phone's Sales & Marketing screen: the month's totals and the saved sales. Staff without access are refused.
export const Route = createFileRoute("/api/public/sales")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSalesDesk",
        input: SalesDeskInput,
        output: SalesDeskOutput,
        handler: async ({ input, supabase, userId }) => {
          await requireSalesStaff(supabase, userId);
          return salesDesk(supabase, input.search);
        },
      }),
    ),
  },
});
