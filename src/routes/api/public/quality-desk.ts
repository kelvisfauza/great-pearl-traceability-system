import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { QualityDeskInput, QualityDeskOutput } from "@/lib/api-schemas/quality";
import { qualityAssessments, qualityWaiting, requireQualityStaff } from "@/lib/quality-desk.server";

// The phone Quality screen: deliveries waiting for an assessment and the newest finished assessments. Reads run
// as the caller, and staff without Quality Control access are refused outright rather than shown an empty list.
export const Route = createFileRoute("/api/public/quality-desk")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getQualityDesk",
        input: QualityDeskInput,
        output: QualityDeskOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireQualityStaff(supabase, userId);
          const [waiting, finished] = await Promise.all([
            qualityWaiting(supabase),
            qualityAssessments(supabase, input.search),
          ]);
          return { waiting, ...finished };
        },
      }),
    ),
  },
});
