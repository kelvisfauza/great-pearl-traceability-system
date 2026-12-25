import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { DecideWalletOpInput, WalletOpResult } from "@/lib/api-schemas/wallet-ops";
import { decideWalletOp } from "@/lib/wallet-ops.server";

// An administrator approves, rejects or enters the wallet owner's code for a waiting wallet operation.
export const Route = createFileRoute("/api/public/wallet-ops-decide")({
  server: {
    handlers: apiHandlers(apiPost({ name: "decideWalletOp", input: DecideWalletOpInput, output: WalletOpResult, handler: async ({ supabase, userId, input }) => decideWalletOp(supabase, userId, input) })),
  },
});
