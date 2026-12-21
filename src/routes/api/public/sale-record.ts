import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { RecordSaleInput, RecordSaleOutput, SaleFormOutput } from "@/lib/api-schemas/sales";
import { recordSale, requireSalesStaff, saleForm } from "@/lib/sales.server";

// Recording a sale from the phone: the customers and stock to choose from, and the save, which the database
// follows by taking the coffee off the store batches.
export const Route = createFileRoute("/api/public/sale-record")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSaleForm",
        output: SaleFormOutput,
        handler: async ({ supabase, userId }) => {
          await requireSalesStaff(supabase, userId);
          return saleForm(supabase);
        },
      }),
      apiPost({
        name: "recordSale",
        input: RecordSaleInput,
        output: RecordSaleOutput,
        handler: async ({ input, supabase, userId }) => {
          await requireSalesStaff(supabase, userId);
          return recordSale(supabase, input);
        },
      }),
    ),
  },
});
