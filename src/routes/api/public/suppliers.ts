import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { SupplierListInput, SupplierListOutput } from "@/lib/api-schemas/suppliers";
import { requireSupplierAccess, supplierList } from "@/lib/suppliers.server";

// The phone's Suppliers list. Staff the supplier records refuse are refused outright rather than shown an empty list.
export const Route = createFileRoute("/api/public/suppliers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSuppliers",
        input: SupplierListInput,
        output: SupplierListOutput,
        handler: async ({ supabase, userId, input }) => supplierList(supabase, await requireSupplierAccess(supabase, userId), input.search),
      }),
    ),
  },
});
