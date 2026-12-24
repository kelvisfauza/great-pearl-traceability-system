import { z } from "zod/v4";

const Token = z.string().min(20).max(4096);

export const RegisterPushDeviceInput = z.object({ token: Token, platform: z.enum(["android", "ios"]), ringChannel: z.string().min(1).max(40).optional(),
  // An iPhone's calling address, which opens the phone's own full-screen call screen; apps from before 24 Dec 2026 send none.
  voipToken: z.string().regex(/^[0-9a-f]{32,400}$/i).optional(),
});
export const ForgetPushDeviceInput = z.object({ token: Token });
export const PushDeviceOutput = z.object({ ok: z.boolean() });
