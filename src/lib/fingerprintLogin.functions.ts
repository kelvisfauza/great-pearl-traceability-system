import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const FingerprintLoginInput = z.object({
  action: z.enum(["begin", "finish"]),
  email: z.string().trim().max(320),
  credential_id: z.string().max(2048).optional(),
});

export type FingerprintLoginResult = {
  ok: boolean;
  error?: string;
  credential_id?: string;
  name?: string;
  token_hash?: string;
  verification_type?: string;
  auth_url?: string;
};

// Sign-in already stays disabled until real assertion verification is available.
// Do not look up an account or expose enrolled credential identifiers beforehand.
export const fingerprintLogin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => FingerprintLoginInput.parse(input))
  .handler(async (): Promise<FingerprintLoginResult> => ({
    ok: false,
    error: "Fingerprint sign-in is temporarily unavailable. Please sign in with your password.",
  }));
