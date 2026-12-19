import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { TradeDeskOutput } from "@/lib/api-schemas/trade";
import { requireTradeStaff, tradeDesk } from "@/lib/trade.server";

// The phone's Trade screen: saved reference prices and the daily price history. Staff without Trade access are refused.
export const Route = createFileRoute("/api/public/trade")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTradeDesk",
        output: TradeDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireTradeStaff(supabase, userId);
          return tradeDesk(supabase);
        },
      }),
    ),
  },
});
