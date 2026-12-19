import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import {
  StoreSuppliersInput,
  StoreSuppliersOutput,
} from "@/lib/api-schemas/store";
import { requireStoreStaff, storeSuppliers } from "@/lib/store-delivery.server";

// Suppliers to choose from when recording a delivery on the phone. New suppliers are still added on the website.
export const Route = createFileRoute("/api/public/store-suppliers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listStoreSuppliers",
        input: StoreSuppliersInput,
        output: StoreSuppliersOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireStoreStaff(supabase, userId);
          return { suppliers: await storeSuppliers(supabase, input.search) };
        },
      }),
    ),
  },
});
