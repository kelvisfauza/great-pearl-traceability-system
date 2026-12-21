import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { PriceRequestOutput, SubmitPriceRequestInput, SubmitPriceRequestOutput } from "@/lib/api-schemas/trade";
import { priceRequestDesk, submitPriceRequest } from "@/lib/trade-prices.server";

// The day's buying prices: whether they are set, and sending them for approval. Staff without Trade access are refused.
export const Route = createFileRoute("/api/public/trade-prices")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getPriceRequest", output: PriceRequestOutput, handler: async ({ supabase, userId }) => priceRequestDesk(supabase, userId) }),
      apiPost({ name: "submitPriceRequest", input: SubmitPriceRequestInput, output: SubmitPriceRequestOutput, handler: async ({ supabase, userId, input }) => submitPriceRequest(supabase, userId, input) }),
    ),
  },
});
