import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  LunchAnswer,
  PerDiemDeskOutput,
  SubmitPerDiemInput,
} from "@/lib/api-schemas/lunch";
import { perDiemDesk, submitPerDiem } from "@/lib/lunch.server";

// Per diem on the phone: the caller's own forms, and handing in a printed form by its number.
export const Route = createFileRoute("/api/public/per-diem")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyPerDiem",
        output: PerDiemDeskOutput,
        handler: async ({ supabase, userId }) => perDiemDesk(supabase, userId),
      }),
      apiPost({
        name: "submitMyPerDiem",
        input: SubmitPerDiemInput,
        output: LunchAnswer,
        handler: async ({ supabase, userId, input }) =>
          submitPerDiem(supabase, userId, input.number),
      }),
    ),
  },
});
