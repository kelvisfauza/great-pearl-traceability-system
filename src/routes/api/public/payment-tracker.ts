import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { PaymentTrackerInput, PaymentTrackerOutput } from "@/lib/api-schemas/tracker";
import { paymentTracker, requirePaymentTracker } from "@/lib/payment-tracker.server";

// The phone Payment Tracker: payments paid in parts, each stage and what is still owed. View-only; staff who may
// not follow payments are refused outright rather than shown an empty list.
export const Route = createFileRoute("/api/public/payment-tracker")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPaymentTracker",
        input: PaymentTrackerInput,
        output: PaymentTrackerOutput,
        handler: async ({ supabase, userId, input }) => {
          await requirePaymentTracker(supabase, userId);
          return paymentTracker(supabase, input.show ?? "open", input.search);
        },
      }),
    ),
  },
});
