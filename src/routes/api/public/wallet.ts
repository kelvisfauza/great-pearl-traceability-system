import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { WalletOutput } from "@/lib/api-schemas/staff-home";
import { balanceCheckStatus, readWallet, requireActiveStaff } from "@/lib/staff-home.server";

// The caller's own wallet. As on the website, the balance stays hidden until the person asks to see it:
// showing it goes through the existing balance-check routine (first look each day free, then its fee).
export const Route = createFileRoute("/api/public/wallet")({
  server: {
    handlers: apiHandlers(
      // Refreshes a balance already shown today, without another balance check.
      apiGet({
        name: "getMyWallet",
        output: WalletOutput,
        handler: async ({ supabase, userId }) => {
          const employee = await requireActiveStaff(supabase, userId);
          const status = await balanceCheckStatus(supabase);
          if (!status.shownToday) throw apiError(403, "Show your balance first.");
          return readWallet(supabase, userId, employee.email, 0);
        },
      }),
      apiPost({
        name: "showMyWallet",
        output: WalletOutput,
        handler: async ({ supabase, userId }) => {
          const employee = await requireActiveStaff(supabase, userId);
          const { data, error } = await supabase.rpc("charge_balance_check");
          if (error) throw error;
          const fee = Number((data as { fee?: unknown } | null)?.fee) || 0;
          return readWallet(supabase, userId, employee.email, fee);
        },
      }),
    ),
  },
});
