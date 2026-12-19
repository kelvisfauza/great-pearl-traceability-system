import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import {
  DeliverySamplingOrdersInput,
  DeliverySamplingOrdersOutput,
} from "@/lib/api-schemas/store";
import {
  deliverySamplingOrders,
  requireStoreStaff,
} from "@/lib/store-delivery.server";

// A supplier's sampling orders that can still be attached to a delivery.
export const Route = createFileRoute("/api/public/store-sampling-orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listDeliverySamplingOrders",
        input: DeliverySamplingOrdersInput,
        output: DeliverySamplingOrdersOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireStoreStaff(supabase, userId);
          return {
            orders: await deliverySamplingOrders(supabase, input.supplierId),
          };
        },
      }),
    ),
  },
});
