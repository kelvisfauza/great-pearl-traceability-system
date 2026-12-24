import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { viewOnlyRequest } from "@/lib/viewOnly";
import { QualityDeskInput, QualityDeskOutput } from "@/lib/api-schemas/quality";
import { samplesToReceiveCount } from "@/lib/lab-samples.server";
import { approvalsWaitingCount } from "@/lib/quality-approval.server";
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
        handler: async ({ supabase, userId, input, request }) => {
          const viewOnly = viewOnlyRequest(request);
          await requireQualityStaff(supabase, userId, viewOnly);
          // A view-only sign-in sees the queue and the finished assessments, not the work lists behind them.
          const [waiting, finished, approvalsWaiting, samplesToReceive] = await Promise.all([
            qualityWaiting(supabase),
            qualityAssessments(supabase, input.search),
            viewOnly ? null : approvalsWaitingCount(supabase, userId),
            viewOnly ? 0 : samplesToReceiveCount(supabase),
          ]);
          return { waiting, ...finished, approvalsWaiting, samplesToReceive };
        },
      }),
    ),
  },
});
