import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import {
  DeliveryBatchInput,
  DeliveryBatchOutput,
} from "@/lib/api-schemas/store";
import {
  requireStoreStaff,
  reserveDeliveryBatch,
} from "@/lib/store-delivery.server";

// Sets aside the batch number shown while a delivery is entered, as the website's form does when it opens.
export const Route = createFileRoute("/api/public/store-delivery-batch")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reserveStoreDeliveryBatch",
        input: DeliveryBatchInput,
        output: DeliveryBatchOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireStoreStaff(supabase, userId);
          return reserveDeliveryBatch(supabase, input.date);
        },
      }),
    ),
  },
});
