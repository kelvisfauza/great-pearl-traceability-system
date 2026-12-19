import { z } from "zod/v4";

export const MyProfile = z.object({
  name: z.string(),
  email: z.string(),
  staffNumber: z.string().nullable(),
  department: z.string().nullable(),
  position: z.string().nullable(),
  role: z.string(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  emergencyContact: z.string().nullable(),
});

export const SettingsDeskOutput = z.object({
  profile: MyProfile,
  /** Null for staff who are not administrators; System Settings is theirs alone on the website too. */
  systemSettings: z
    .array(
      z.object({
        title: z.string(),
        items: z.array(z.object({ key: z.string(), title: z.string(), keywords: z.string(), url: z.string() })),
      }),
    )
    .nullable(),
});

export const ProfileUpdateInput = z.object({
  phone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(200).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
});
export const ProfileUpdateOutput = z.object({ ok: z.boolean(), message: z.string(), profile: MyProfile });
