import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { VendorListOutput } from "@/lib/api-schemas/vendors";
import { vendorList } from "@/lib/vendors.server";

// The vendor accounts shown on the phone's Procurement screen, behind the same Procurement access check.
export const Route = createFileRoute("/api/public/vendors")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listVendorAccounts",
        output: VendorListOutput,
        handler: async ({ supabase, userId }) => vendorList(supabase, userId),
      }),
    ),
  },
});
