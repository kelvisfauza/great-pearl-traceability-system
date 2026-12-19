import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPatch } from "@/lib/api-route";
import { SupplierInput, SupplierOutput, SupplierUpdateInput, SupplierUpdateOutput } from "@/lib/api-schemas/suppliers";
import { requireSupplierAccess, supplierProfile, updateSupplier } from "@/lib/suppliers.server";

// One supplier on the phone: details and deliveries, and an administrator's edit of the details.
export const Route = createFileRoute("/api/public/suppliers/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSupplier",
        input: SupplierInput,
        output: SupplierOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireSupplierAccess(supabase, userId);
          return supplierProfile(supabase, input.id);
        },
      }),
      apiPatch({
        name: "updateSupplier",
        input: SupplierUpdateInput,
        output: SupplierUpdateOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireSupplierAccess(supabase, userId);
          return updateSupplier(supabase, input);
        },
      }),
    ),
  },
});
