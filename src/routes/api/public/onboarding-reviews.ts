import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DecideOnboardingInput, OnboardingReviewsOutput, OnboardingStepOutput } from "@/lib/api-schemas/onboarding";
import { decideOnboarding, listOnboardingReviews } from "@/lib/onboarding.server";

// Administrators review the details new staff sent at first sign-in. Administrators only.
export const Route = createFileRoute("/api/public/onboarding-reviews")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "listOnboardingReviews", output: OnboardingReviewsOutput, handler: ({ supabase, userId }) => listOnboardingReviews(supabase, userId) }),
      apiPost({
        name: "decideOnboarding",
        input: DecideOnboardingInput,
        output: OnboardingStepOutput,
        handler: ({ supabase, userId, input }) => decideOnboarding(supabase, userId, input),
      }),
    ),
  },
});
