import { z } from "zod/v4";

export const StartResetInput = z.object({ email: z.string().min(3).max(200) });
export const FinishResetInput = z.object({ email: z.string().min(3).max(200), code: z.string().min(4).max(8), password: z.string().min(1).max(200) });
export const ResetStepOutput = z.object({ ok: z.boolean(), message: z.string() });

const Reset = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  department: z.string().nullable(),
  requestedAt: z.iso.datetime({ offset: true }),
  status: z.string(),
  decidedBy: z.string().nullable(),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  reason: z.string().nullable(),
  // False for the administrator's own request, which another administrator must decide.
  canDecide: z.boolean(),
});
export const PasswordResetsOutput = z.object({ waiting: z.array(Reset), decided: z.array(Reset) });
export const DecideResetInput = z.object({ id: z.string().uuid(), approve: z.boolean(), reason: z.string().max(300).optional() });
