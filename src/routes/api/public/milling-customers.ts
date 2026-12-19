import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MillingCustomersInput, MillingCustomersOutput } from "@/lib/api-schemas/milling";
import { millingCustomerList, requireMillingStaff } from "@/lib/milling-desk.server";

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
    ),
  },
});
