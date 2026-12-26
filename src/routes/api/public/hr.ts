import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPatch, apiPost, apiPut } from "@/lib/api-route";
import { ApplicantCredentialsInput, CreateStaffInput, CreateStaffOutput, HrDeskOutput, ResendCredentialsInput } from "@/lib/api-schemas/onboarding";
import { createApplicantCredentials, createStaffAccount, hrDesk, resendApplicantCredentials } from "@/lib/staff-accounts.server";

// Human Resources: job applicants, a new user made by an administrator, and sign-in details for an applicant.
// HR staff and administrators only; creating a user from scratch is for administrators.
export const Route = createFileRoute("/api/public/hr")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getHrDesk", output: HrDeskOutput, handler: ({ supabase, userId }) => hrDesk(supabase, userId) }),
      apiPost({
        name: "createStaffAccount",
        input: CreateStaffInput,
        output: CreateStaffOutput,
        handler: ({ supabase, userId, input }) => createStaffAccount(supabase, userId, input),
      }),
      apiPut({
        name: "createApplicantCredentials",
        input: ApplicantCredentialsInput,
        output: CreateStaffOutput,
        handler: ({ supabase, userId, input }) => createApplicantCredentials(supabase, userId, input),
      }),
      apiPatch({
        name: "resendApplicantCredentials",
        input: ResendCredentialsInput,
        output: CreateStaffOutput,
        handler: ({ supabase, userId, input }) => resendApplicantCredentials(supabase, userId, input),
      }),
    ),
  },
});
