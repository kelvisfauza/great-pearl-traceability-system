import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiGet, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { CallIdInput, FinishCallOutput, GroupCallOutput, GroupCallStateOutput, LeaveGroupCallInput, StartGroupCallInput } from "@/lib/api-schemas/chat";
import { groupCallState, joinGroupCall, leaveGroupCall, startGroupCall } from "@/lib/staff-chat.server";

// Group calls on the phone: starting one, joining one you were invited to, who is in it, and leaving or declining.
export const Route = createFileRoute("/api/public/group-call")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getGroupCallState", input: CallIdInput, output: GroupCallStateOutput, handler: async ({ supabase, userId, input }) => groupCallState(supabase, userId, input.id) }),
      apiPost({ name: "startGroupCall", input: StartGroupCallInput, output: GroupCallOutput, handler: async ({ supabase, userId, input }) => startGroupCall(supabase, userId, input) }),
      apiPut({ name: "joinGroupCall", input: CallIdInput, output: GroupCallOutput, handler: async ({ supabase, userId, input }) => joinGroupCall(supabase, userId, input.id) }),
      apiDelete({ name: "leaveGroupCall", input: LeaveGroupCallInput, output: FinishCallOutput, handler: async ({ supabase, userId, input }) => leaveGroupCall(supabase, userId, input) }),
    ),
  },
});
