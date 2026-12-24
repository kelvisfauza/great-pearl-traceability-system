import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { viewOnlyRequest } from "@/lib/viewOnly";
import {
  NewDeliveryInput,
  NewDeliveryOutput,
  StoreDeliveriesInput,
  StoreDeliveriesOutput,
} from "@/lib/api-schemas/store";
import {
  DELIVERY_COLUMNS,
  requireStoreStaff,
  saveStoreDelivery,
  toDelivery,
} from "@/lib/store-delivery.server";
import {
  deliverySearchTerm,
  deliveryTotals,
  kampalaDay,
} from "@/lib/storeDeliveries";

const PAGE = 30;

// The phone Store screen: saved coffee deliveries, newest first. Reads run as the caller, and the screen is
// refused outright to staff without Store access so they never see a list that only looks empty.
export const Route = createFileRoute("/api/public/store-deliveries")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listStoreDeliveries",
        input: StoreDeliveriesInput,
        output: StoreDeliveriesOutput,
        handler: async ({ supabase, userId, input, request }) => {
          await requireStoreStaff(supabase, userId, viewOnlyRequest(request));

          const today = kampalaDay();

          let list = supabase
            .from("coffee_records")
            .select(DELIVERY_COLUMNS)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(PAGE + 1);
          if (input.before) list = list.lt("created_at", input.before);
          const term = deliverySearchTerm(input.search);
          if (term)
            list = list.or(
              `supplier_name.ilike.%${term}%,batch_number.ilike.%${term}%`,
            );

          const [rows, todays] = await Promise.all([
            list,
            supabase
              .from("coffee_records")
              .select("kilograms, bags")
              .eq("date", today)
              .limit(1000),
          ]);
          if (rows.error) throw rows.error;
          if (todays.error) throw todays.error;

          const page = (rows.data ?? []).slice(0, PAGE);
          const last = page[page.length - 1];
          return {
            today: deliveryTotals(todays.data ?? []),
            deliveries: page.map(toDelivery),
            nextBefore:
              (rows.data ?? []).length > PAGE && last
                ? new Date(last.created_at).toISOString()
                : null,
          };
        },
      }),
      // Recording a delivery from the phone: the same checks and the same saved record as the website's form.
      apiPost({
        name: "createStoreDelivery",
        input: NewDeliveryInput,
        output: NewDeliveryOutput,
        handler: async ({ supabase, userId, input }) => {
          const employee = await requireStoreStaff(supabase, userId);
          return saveStoreDelivery(supabase, employee, input);
        },
      }),
    ),
  },
});
