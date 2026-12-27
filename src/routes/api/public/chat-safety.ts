import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { ReportMessageInput, ReportMessageOutput, SetBlockInput, SetBlockOutput } from "@/lib/api-schemas/chat";
import { reportChatMessage, setChatBlock } from "@/lib/staff-chat.server";

// Staying safe in chats on the phone: reporting someone else's message to the administrators, and blocking or unblocking a colleague.
export const Route = createFileRoute("/api/public/chat-safety")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "reportChatMessage", input: ReportMessageInput, output: ReportMessageOutput, handler: async ({ supabase, userId, input }) => reportChatMessage(supabase, userId, input) }),
      apiPut({ name: "setChatBlock", input: SetBlockInput, output: SetBlockOutput, handler: async ({ supabase, userId, input }) => setChatBlock(supabase, userId, input) }),
    ),
  },
});
