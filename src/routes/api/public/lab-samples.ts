import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { LabSamplesOutput, ReceiveSampleInput, ReceiveSampleOutput } from "@/lib/api-schemas/sampling";
import { labSamples, receiveSample } from "@/lib/lab-samples.server";
import { requireQualityStaff } from "@/lib/quality-desk.server";

// Receiving samples in the lab from the phone's Quality screen: the sampling orders the lab has not finished,
// and the website's "Confirm received" step. Staff without Quality Control access are refused.
export const Route = createFileRoute("/api/public/lab-samples")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listLabSamples",
        output: LabSamplesOutput,
        handler: async ({ supabase, userId }) => {
          await requireQualityStaff(supabase, userId);
          return { samples: await labSamples(supabase) };
        },
      }),
      apiPost({
        name: "receiveLabSample",
        input: ReceiveSampleInput,
        output: ReceiveSampleOutput,
        handler: async ({ supabase, userId, input }) => {
          const employee = await requireQualityStaff(supabase, userId);
          return receiveSample(supabase, employee, input);
        },
      }),
    ),
  },
});
