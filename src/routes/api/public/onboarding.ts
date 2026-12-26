import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { LessonInput, MyOnboardingOutput, OnboardingStepOutput, SubmitOnboardingInput } from "@/lib/api-schemas/onboarding";
import { completeMyLesson, getMyOnboarding, submitMyOnboarding } from "@/lib/onboarding.server";

// A new staff member's own first sign-in details and guided lessons, for the phone and the website.
export const Route = createFileRoute("/api/public/onboarding")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getMyOnboarding", output: MyOnboardingOutput, handler: ({ supabase, userId }) => getMyOnboarding(supabase, userId) }),
      apiPost({
        name: "submitMyOnboarding",
        input: SubmitOnboardingInput,
        output: OnboardingStepOutput,
        handler: ({ supabase, userId, input }) => submitMyOnboarding(supabase, userId, input.details),
      }),
      apiPut({
        name: "completeMyLesson",
        input: LessonInput,
        output: OnboardingStepOutput,
        handler: ({ supabase, userId, input }) => completeMyLesson(supabase, userId, input.id),
      }),
    ),
  },
});
