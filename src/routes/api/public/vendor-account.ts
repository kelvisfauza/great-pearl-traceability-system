import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import {
  VendorAccountInput,
  VendorAccountOutput,
} from "@/lib/api-schemas/vendors";
import { vendorAccount } from "@/lib/vendors.server";

// One vendor's requests and payments with the details of each record, as the website's vendor statement.
export const Route = createFileRoute("/api/public/vendor-account")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getVendorAccount",
        input: VendorAccountInput,
        output: VendorAccountOutput,
        handler: async ({ supabase, userId, input }) =>
          vendorAccount(supabase, userId, input.vendor),
      }),
    ),
  },
});
