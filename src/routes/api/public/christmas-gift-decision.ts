import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { DecideGiftInput, GiftActionOutput } from "@/lib/api-schemas/christmas-gifts";
import { decideGift } from "@/lib/christmas-gifts.server";

// A separate authorized approver approves or rejects an assessed Christmas gift; approval pays nothing by itself.
export const Route = createFileRoute("/api/public/christmas-gift-decision")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "decideChristmasGift", input: DecideGiftInput, output: GiftActionOutput, handler: async ({ supabase, userId, input }) => decideGift(supabase, userId, input) }),
    ),
  },
});
