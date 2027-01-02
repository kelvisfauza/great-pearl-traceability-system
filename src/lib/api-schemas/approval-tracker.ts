import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

// Requests the caller approved, and where each has reached since.
export const ApprovalTrackerOutput = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      requestedBy: z.string(),
      amount: z.number().nullable(),
      // What the caller did: "You approved it as Admin", "You released it as Finance".
      myPart: z.string(),
      updatedAt: timestamp.nullable(),
      // waiting: still moving; checking: payment result not confirmed; paid: finished; stopped: rejected, expired or cancelled.
      state: z.enum(["waiting", "checking", "paid", "stopped"]),
      headline: z.string(),
      detail: z.string().nullable(),
      steps: z.array(z.object({ label: z.string(), state: z.enum(["done", "now", "later", "stopped"]), note: z.string().nullable(), at: timestamp.nullable() })),
    }),
  ),
});
