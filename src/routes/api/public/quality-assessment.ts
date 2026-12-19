import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  AssessmentStartInput,
  AssessmentStartOutput,
  NewAssessmentInput,
  NewAssessmentOutput,
} from "@/lib/api-schemas/quality";
import { assessmentStart, saveAssessment } from "@/lib/quality-assessment.server";

// Entering a Quality assessment from the phone: what the form opens with, and the save. The save makes the same
// records as the website's Quality Control form and works the price out here, never from what the phone sends.
export const Route = createFileRoute("/api/public/quality-assessment")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "startQualityAssessment",
        input: AssessmentStartInput,
        output: AssessmentStartOutput,
        handler: ({ supabase, userId, input }) => assessmentStart(supabase, userId, input.deliveryId),
      }),
      apiPost({
        name: "createQualityAssessment",
        input: NewAssessmentInput,
        output: NewAssessmentOutput,
        handler: ({ supabase, userId, input }) => saveAssessment(supabase, userId, input),
      }),
    ),
  },
});
