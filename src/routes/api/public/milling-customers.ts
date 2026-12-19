import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  MillingCustomerInput,
  MillingCustomersInput,
  MillingCustomersOutput,
  MillingSavedOutput,
} from "@/lib/api-schemas/milling";
import { millingCustomerList, requireMillingStaff } from "@/lib/milling-desk.server";
import { addCustomer } from "@/lib/milling-record.server";

// Milling customers for the phone, those owing the most first, searched by name or phone number.
export const Route = createFileRoute("/api/public/milling-customers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMillingCustomers",
        input: MillingCustomersInput,
        output: MillingCustomersOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireMillingStaff(supabase, userId);
          return millingCustomerList(supabase, input.search);
        },
      }),
      apiPost({
        name: "addMillingCustomer",
        input: MillingCustomerInput,
        output: MillingSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireMillingStaff(supabase, userId);
          return addCustomer(supabase, input);
        },
      }),
    ),
  },
});
