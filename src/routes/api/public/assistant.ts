import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AssistantInput, AssistantOutput } from "@/lib/api-schemas/assistant";
import { readAssistantAnswer } from "@/lib/assistant";
import { requireActiveStaff } from "@/lib/staff-home.server";

// The phone's universal search with its AI: the website's own ai-search service, asked as the signed-in person, so
// what they may read and what the AI may say stay one rule set.
export const Route = createFileRoute("/api/public/assistant")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "askAssistant",
        input: AssistantInput,
        output: AssistantOutput,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          const { data, error } = await supabase.functions.invoke("ai-search", { body: { query: input.query, messages: input.messages ?? [] } });
          if (error) console.error("ai-search gave no answer:", error.message);
          const answer = error ? null : readAssistantAnswer(data);
          if (!answer) return { ok: false, answer: "The search could not be reached just now. Try again in a moment.", records: [], links: [] };
          return { ok: true, ...answer };
        },
      }),
    ),
  },
});
