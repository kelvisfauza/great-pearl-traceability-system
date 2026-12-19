import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPatch } from "@/lib/api-route";
import { ItActionOutput, ItErrorUpdateInput, ItProblemsOutput } from "@/lib/api-schemas/it";
import { itProblems, updateItError } from "@/lib/it-desk.server";

// Unresolved system errors and the week's failed texts, and marking an error as looked into or resolved.
export const Route = createFileRoute("/api/public/it-problems")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getItProblems", output: ItProblemsOutput, handler: async ({ supabase, userId }) => itProblems(supabase, userId) }),
      apiPatch({ name: "updateItError", input: ItErrorUpdateInput, output: ItActionOutput, handler: async ({ supabase, userId, input }) => updateItError(supabase, userId, input) }),
    ),
  },
});
