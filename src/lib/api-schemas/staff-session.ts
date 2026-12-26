import { z } from "zod/v4";

export const SignInEmailInput = z.object({ email: z.string().trim().min(3).max(254) });
export const SignInEmailOutput = z.object({ email: z.string() });

export const StaffSessionInput = z.object({
  // A random ID the phone creates once and keeps; it identifies this install for new-device approval.
  deviceId: z.string().trim().min(8).max(100),
  platform: z.string().trim().min(1).max(20),
  osVersion: z.string().trim().max(60).optional(),
  deviceName: z.string().trim().max(120).optional(),
  // True right after the password was entered, false when the app reopens with a saved session.
  freshSignIn: z.boolean(),
});

export const StaffSessionOutput = z.object({
  access: z.enum(["granted", "code_required", "disabled", "no_staff_record", "device_blocked"]),
  name: z.string().nullable(),
  department: z.string().nullable(),
  role: z.string().nullable(),
  email: z.string().nullable(),
  deviceApproved: z.boolean(),
  // A sign-in that may only look at Dashboard, Inventory, Quality and Store.
  viewOnly: z.boolean(),
  // Whether a new staff member still owes their first sign-in details: none, required, submitted, sent_back or approved.
  onboarding: z.string().optional(),
});

export const SendSignInCodeOutput = z.object({ sent: z.boolean(), sentToPhone: z.boolean() });

export const VerifySignInCodeInput = z.object({ code: z.string().trim().regex(/^\d{4,8}$/) });
export const VerifySignInCodeOutput = z.object({ verified: z.boolean(), message: z.string().nullable() });
