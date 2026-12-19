import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ItPeopleInput, ItPeopleOutput } from "@/lib/api-schemas/it";
import { itPeople } from "@/lib/it-desk.server";

// Who is online and a day's sign-ins, for the phone's IT Department.
export const Route = createFileRoute("/api/public/it-people")({
  server: { handlers: apiHandlers(apiGet({ name: "getItPeople", input: ItPeopleInput, output: ItPeopleOutput, handler: async ({ supabase, userId, input }) => itPeople(supabase, userId, input.day) })) },
});
