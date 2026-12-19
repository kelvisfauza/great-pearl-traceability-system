import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  NewSamplingOrderInput,
  NewSamplingOrderOutput,
  SamplingOrdersOutput,
} from "@/lib/api-schemas/sampling";
import {
  samplingOrders,
  saveSamplingOrder,
} from "@/lib/sampling-orders.server";
import { requireStoreStaff } from "@/lib/store-delivery.server";

// Sampling orders on the phone's Store screen: the website's list and its new-order form.
export const Route = createFileRoute("/api/public/sampling-orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSamplingOrders",
        output: SamplingOrdersOutput,
        handler: async ({ supabase, userId }) => {
          await requireStoreStaff(supabase, userId);
          return { orders: await samplingOrders(supabase) };
        },
      }),
      apiPost({
        name: "createSamplingOrder",
        input: NewSamplingOrderInput,
        output: NewSamplingOrderOutput,
        handler: async ({ supabase, userId, input }) => {
          const employee = await requireStoreStaff(supabase, userId);
          return saveSamplingOrder(supabase, employee, input);
        },
      }),
    ),
  },
});
