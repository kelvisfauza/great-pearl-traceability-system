import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { TakeApprovalPromptOutput } from "@/lib/api-schemas/approval-prompt";
import { takeApprovalPrompt } from "@/lib/approval-prompt.server";

// The phone collects the approval the website sent to it, once, and opens its screen.
export const Route = createFileRoute("/api/public/approval-prompt/take")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "takeApprovalPrompt", output: TakeApprovalPromptOutput, handler: async ({ supabase, userId }) => takeApprovalPrompt(supabase, userId) }),
    ),
  },
});
