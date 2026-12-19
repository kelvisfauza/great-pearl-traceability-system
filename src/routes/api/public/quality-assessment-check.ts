import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AssessmentCheckInput, AssessmentCheckOutput } from "@/lib/api-schemas/quality";
import { checkAssessment } from "@/lib/quality-assessment.server";

// Works out the price and any rejection for typed readings, with the website's calculators. Nothing is saved.
export const Route = createFileRoute("/api/public/quality-assessment-check")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "checkQualityAssessment",
        input: AssessmentCheckInput,
        output: AssessmentCheckOutput,
        handler: ({ supabase, userId, input }) => checkAssessment(supabase, userId, input),
      }),
    ),
  },
});
