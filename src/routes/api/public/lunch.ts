import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  CreateLunchListInput,
  LunchAnswer,
  LunchDeskOutput,
} from "@/lib/api-schemas/lunch";
import { createLunchList, lunchDesk } from "@/lib/lunch.server";

// Lunch Allowances on the phone: the lunch lists, and an administrator's new list (which counts as the Admin approval).
export const Route = createFileRoute("/api/public/lunch")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLunchDesk",
        output: LunchDeskOutput,
        handler: async ({ supabase, userId }) => lunchDesk(supabase, userId),
      }),
      apiPost({
        name: "createLunchList",
        input: CreateLunchListInput,
        output: LunchAnswer,
        handler: async ({ supabase, userId, input }) =>
          createLunchList(supabase, userId, input),
      }),
    ),
  },
});
