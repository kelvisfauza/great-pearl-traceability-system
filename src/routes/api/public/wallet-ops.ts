import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreateWalletOpInput, WalletOpResult, WalletOpsOutput } from "@/lib/api-schemas/wallet-ops";
import { createWalletOp, walletOpsDesk } from "@/lib/wallet-ops.server";

// Administrators' wallet operations on the phone: the list, and starting a credit, debit, transfer or withdrawal.
export const Route = createFileRoute("/api/public/wallet-ops")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getWalletOps", output: WalletOpsOutput, handler: async ({ supabase, userId }) => walletOpsDesk(supabase, userId) }),
      apiPost({ name: "createWalletOp", input: CreateWalletOpInput, output: WalletOpResult, handler: async ({ supabase, userId, input }) => createWalletOp(supabase, userId, input) }),
    ),
  },
});
