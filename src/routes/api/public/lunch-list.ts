import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  LunchAnswer,
  LunchListInput,
  LunchListOutput,
  ReleaseLunchListInput,
} from "@/lib/api-schemas/lunch";
import { lunchList, releaseLunchList } from "@/lib/lunch.server";

// One lunch list with its people, and its Finance release through the website's release service.
export const Route = createFileRoute("/api/public/lunch-list")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLunchList",
        input: LunchListInput,
        output: LunchListOutput,
        handler: async ({ supabase, userId, input }) =>
          lunchList(supabase, userId, input.id),
      }),
      apiPost({
        name: "releaseLunchList",
        input: ReleaseLunchListInput,
        output: LunchAnswer,
        handler: async ({ supabase, userId, input }) =>
          releaseLunchList(supabase, userId, input),
      }),
    ),
  },
});
