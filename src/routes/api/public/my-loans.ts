import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MyLoansOutput } from "@/lib/api-schemas/vault-services";
import { myLoans } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The caller's own loans and the loans they guarantee, to view. Requesting, repaying and guarantor replies
// stay on the website.
export const Route = createFileRoute("/api/public/my-loans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyLoans",
        output: MyLoansOutput,
        handler: async ({ supabase, userId, request }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return myLoans(supabase, userId, `${(process.env["LOVABLE_SITE_URL"] || new URL(request.url).origin).replace(/\/+$/, "")}/quick-loans`);
        },
      }),
    ),
  },
});
