// Profile photos for the phone app. Reading goes through the caller's own access to the private photo store
// (any active staff member may look), and a person can only ever replace their own photo.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { FinishPhotoOutput, StartPhotoOutput } from "./api-schemas/settings";
import { requireActiveStaff } from "./staff-home.server";
import { isPhoto, PHOTO_BUCKET, PHOTO_MAX_BYTES, photoPath, photoPathBelongs, photoProblem, photoSource } from "./staffPhoto";

type Client = SupabaseClient<Database>;
const LINK_SECONDS = 8 * 60 * 60;

/** An address the phone can show for each saved photo value; a photo that cannot be read is simply left out. */
export async function photoLinks(supabase: Client, values: (string | null | undefined)[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  const stored = new Map<string, string[]>();
  for (const value of values) {
    if (!value || links.has(value)) continue;
    const source = photoSource(value);
    if (source?.kind === "link") links.set(value, source.url);
    else if (source?.kind === "stored") stored.set(source.path, [...(stored.get(source.path) ?? []), value]);
  }
  if (stored.size > 0) {
    const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls([...stored.keys()], LINK_SECONDS);
    for (const row of data ?? []) if (row.path && row.signedUrl && !row.error) for (const value of stored.get(row.path) ?? []) links.set(value, row.signedUrl);
  }
  return links;
}

/** The saved photo of each of these people, by sign-in number. A failed read shows initials, never an error. */
export async function staffPhotos(supabase: Client, userIds: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return found;
  try {
    const { data, error } = await supabase.rpc("get_chat_participants_info", { _user_ids: unique });
    if (error || !Array.isArray(data)) return found;
    const rows = data.filter((row) => row.auth_user_id && row.avatar_url);
    const links = await photoLinks(
      supabase,
      rows.map((row) => row.avatar_url),
    );
    for (const row of rows) {
      const link = links.get(row.avatar_url);
      if (link) found.set(row.auth_user_id, link);
    }
  } catch {
    // A photo that cannot be read never stops the page it sits on.
  }
  return found;
}

export async function myPhoto(supabase: Client, userId: string): Promise<string | null> {
  return (await staffPhotos(supabase, [userId])).get(userId) ?? null;
}

/** Checks the picture and hands the phone a one-time address to upload it to, inside the person's own folder. */
export async function startMyPhoto(supabase: Client, userId: string, file: { mime: string; bytes: number }, now: Date = new Date()): Promise<z.infer<typeof StartPhotoOutput>> {
  await requireActiveStaff(supabase, userId);
  const problem = photoProblem(file);
  if (problem) return { ok: false, message: problem, uploadUrl: null, path: null };
  const path = photoPath(userId, file.mime, now.getTime());
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.signedUrl) return { ok: false, message: "The picture could not be prepared for saving. Try again.", uploadUrl: null, path: null };
  return { ok: true, message: "Ready.", uploadUrl: data.signedUrl, path };
}

/** Makes an uploaded picture the caller's profile photo, once it is confirmed to be their own real picture. */
export async function finishMyPhoto(supabase: Client, userId: string, path: string): Promise<z.infer<typeof FinishPhotoOutput>> {
  await requireActiveStaff(supabase, userId);
  const refuse = (message: string) => ({ ok: false, message, photo: null });
  if (!photoPathBelongs(userId, path)) return refuse("That picture does not belong to your account. Your photo was not changed.");
  const store = supabase.storage.from(PHOTO_BUCKET);
  const file = await store.download(path);
  if (file.error || !file.data) return refuse("The picture did not arrive. Your photo was not changed; try again.");
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if (bytes.length > PHOTO_MAX_BYTES || !isPhoto(bytes, path)) {
    await store.remove([path]);
    return refuse("That file is not a JPG, PNG or WebP picture of up to 5 MB. Your photo was not changed.");
  }
  // Saved in the same form the website saves it, through the routine that only ever changes the caller's own record.
  const { data, error } = await supabase.rpc("update_own_employee_profile", { _avatar_url: store.getPublicUrl(path).data.publicUrl });
  if (error || (data as { success?: unknown } | null)?.success !== true) {
    await store.remove([path]);
    return refuse("Your photo could not be saved. Nothing was changed.");
  }
  return { ok: true, message: "Your profile photo was changed.", photo: (await photoLinks(supabase, [path])).get(path) ?? null };
}
