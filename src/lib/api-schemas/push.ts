import { z } from "zod/v4";

const Token = z.string().min(20).max(4096);

export const RegisterPushDeviceInput = z.object({ token: Token, platform: z.enum(["android", "ios"]) });
export const ForgetPushDeviceInput = z.object({ token: Token });
export const PushDeviceOutput = z.object({ ok: z.boolean() });
