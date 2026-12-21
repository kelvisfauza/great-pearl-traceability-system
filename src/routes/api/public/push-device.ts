import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPut } from "@/lib/api-route";
import { ForgetPushDeviceInput, PushDeviceOutput, RegisterPushDeviceInput } from "@/lib/api-schemas/push";
import { forgetPushDevice, registerPushDevice } from "@/lib/push.server";

// The phone's push address: saved when a person signs in on it, removed when they sign out.
export const Route = createFileRoute("/api/public/push-device")({
  server: {
    handlers: apiHandlers(
      apiPut({ name: "registerPushDevice", input: RegisterPushDeviceInput, output: PushDeviceOutput, handler: async ({ supabase, userId, input }) => registerPushDevice(supabase, userId, input) }),
      apiDelete({ name: "forgetPushDevice", input: ForgetPushDeviceInput, output: PushDeviceOutput, handler: async ({ supabase, userId, input }) => forgetPushDevice(supabase, userId, input.token) }),
    ),
  },
});
