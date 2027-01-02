import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { KeptReportInput, KeptReportOutput, KeptReportsOutput } from "@/lib/api-schemas/kept-entries";
import { keptReports, reportKept } from "@/lib/kept-entries.server";

// Entries still held on phones: each phone reports its own, administrators read which staff and phone hold any.
export const Route = createFileRoute("/api/public/kept-entries")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "listKeptOnPhones", output: KeptReportsOutput, handler: async ({ supabase, userId }) => keptReports(supabase, userId) }),
      apiPost({
        name: "reportKeptEntries",
        input: KeptReportInput,
        output: KeptReportOutput,
        handler: async ({ supabase, userId, input }) => reportKept(supabase, userId, input),
      }),
    ),
  },
});
