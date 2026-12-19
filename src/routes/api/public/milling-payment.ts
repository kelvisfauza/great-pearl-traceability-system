import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { MillingPaymentInput, MillingSavedOutput } from "@/lib/api-schemas/milling";
import { requireMillingStaff } from "@/lib/milling-desk.server";
import { recordPayment } from "@/lib/milling-record.server";

// Recording a payment received from a milling customer, up to what they owe.
export const Route = createFileRoute("/api/public/milling-payment")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordMillingPayment",
        input: MillingPaymentInput,
        output: MillingSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          const staff = await requireMillingStaff(supabase, userId);
          return recordPayment(supabase, staff, input);
        },
      }),
    ),
  },
});
