import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { BuyingPricesOutput } from "@/lib/api-schemas/trade";
import { buyingPriceBoard } from "@/lib/trade.server";

// Today's buying prices for the phone's sign-in screen. Open to anyone: it returns only the buying prices the
// company already texts to suppliers, never market references, history, names or any staff record.
export const Route = createFileRoute("/api/public/today-prices")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTodayPrices",
        public: true,
        output: BuyingPricesOutput,
        handler: () => buyingPriceBoard(),
      }),
    ),
  },
});
