import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AssessGiftInput, ChristmasGiftsOutput, GiftActionOutput } from "@/lib/api-schemas/christmas-gifts";
import { assessGift, giftDesk } from "@/lib/christmas-gifts.server";

// Christmas gifts on the phone: the management list with the saved vouchers, and an Administrator's assessment.
export const Route = createFileRoute("/api/public/christmas-gifts")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getChristmasGifts", output: ChristmasGiftsOutput, handler: async ({ supabase, userId }) => giftDesk(supabase, userId) }),
      apiPost({ name: "assessChristmasGift", input: AssessGiftInput, output: GiftActionOutput, handler: async ({ supabase, userId, input }) => assessGift(supabase, userId, input) }),
    ),
  },
});
