import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ProcurementSuppliersInput, ProcurementSuppliersOutput } from "@/lib/api-schemas/procurement";
import { procurementSuppliers, requireProcurementStaff } from "@/lib/procurement-desk.server";

// The supplier list on the phone Procurement screen, behind the same Procurement access check.
export const Route = createFileRoute("/api/public/procurement-suppliers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProcurementSuppliers",
        input: ProcurementSuppliersInput,
        output: ProcurementSuppliersOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireProcurementStaff(supabase, userId);
          return procurementSuppliers(supabase, input.search);
        },
      }),
    ),
  },
});
