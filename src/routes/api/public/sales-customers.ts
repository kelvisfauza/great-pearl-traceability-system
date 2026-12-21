import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AddSalesCustomerInput, AddSalesCustomerOutput, SalesCustomersOutput } from "@/lib/api-schemas/sales";
import { addSalesCustomer, requireSalesStaff, salesCustomers } from "@/lib/sales.server";

// The phone's customers: the saved buyers with their sales, and adding one as the website form does.
export const Route = createFileRoute("/api/public/sales-customers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSalesCustomers",
        output: SalesCustomersOutput,
        handler: async ({ supabase, userId }) => {
          await requireSalesStaff(supabase, userId);
          return salesCustomers(supabase);
        },
      }),
      apiPost({
        name: "addSalesCustomer",
        input: AddSalesCustomerInput,
        output: AddSalesCustomerOutput,
        handler: async ({ input, supabase, userId }) => {
          await requireSalesStaff(supabase, userId);
          return addSalesCustomer(supabase, input);
        },
      }),
    ),
  },
});
