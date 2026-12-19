import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPatch, apiPost } from "@/lib/api-route";
import { ItAccountInput, ItAccountOutput, ItAccountPermissionsInput, ItAccountStatusInput, ItActionOutput } from "@/lib/api-schemas/it";
import { changeAccountPermissions, itAccount, setAccountStatus } from "@/lib/it-desk.server";

// One staff account: its state and access, disabling or enabling it, and switching its permissions. Administrators only.
export const Route = createFileRoute("/api/public/it-accounts/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getItAccount", input: ItAccountInput, output: ItAccountOutput, handler: async ({ supabase, userId, input }) => itAccount(supabase, userId, input.id) }),
      apiPost({ name: "setItAccountStatus", input: ItAccountStatusInput, output: ItActionOutput, handler: async ({ supabase, userId, input }) => setAccountStatus(supabase, userId, input) }),
      apiPatch({ name: "changeItAccountPermissions", input: ItAccountPermissionsInput, output: ItActionOutput, handler: async ({ supabase, userId, input }) => changeAccountPermissions(supabase, userId, input) }),
    ),
  },
});
