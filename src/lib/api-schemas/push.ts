import { z } from "zod/v4";

const Token = z.string().min(20).max(4096);

export const RegisterPushDeviceInput = z.object({ token: Token, platform: z.enum(["android", "ios"]), ringChannel: z.string().min(1).max(40).optional() });
export const ForgetPushDeviceInput = z.object({ token: Token });
export const PushDeviceOutput = z.object({ ok: z.boolean() });
