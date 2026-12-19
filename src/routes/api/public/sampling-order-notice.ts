import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import {
  SamplingNoticeInput,
  SamplingNoticeOutput,
} from "@/lib/api-schemas/sampling";
import { notifySamplingOrder } from "@/lib/sampling-orders.server";
import { requireStoreStaff } from "@/lib/store-delivery.server";

// Tells the lab about a sampling order just created on the phone, through the website's notification service.
export const Route = createFileRoute("/api/public/sampling-order-notice")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "notifySamplingOrder",
        input: SamplingNoticeInput,
        output: SamplingNoticeOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireStoreStaff(supabase, userId);
          return notifySamplingOrder(supabase, input.orderId);
        },
      }),
    ),
  },
});
