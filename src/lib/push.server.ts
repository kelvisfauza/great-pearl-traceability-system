import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { pushMessage, ringChannelFor, tokenIsStale, type PushNote } from "./pushNote";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";
// The phone app made for this project; the older app's addresses are left to the older sender.
const APP = "expo";
const SEND_TIMEOUT_MS = 5000;

/** Saves this phone's push address for the signed-in person, and takes it away from anyone who used the phone before. */
export async function registerPushDevice(supabase: Client, userId: string, entry: { token: string; platform: "android" | "ios"; ringChannel?: string | undefined }): Promise<{ ok: boolean }> {
  await requireActiveStaff(supabase, userId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // One phone rings for one person: the last to sign in on it.
  await supabaseAdmin.from("device_tokens").delete().eq("token", entry.token).neq("user_id", userId);
  // ring_channel: which ringtone this installed app has, so an updated app rings with the louder one.
  const row = { user_id: userId, token: entry.token, platform: entry.platform, app: APP, ring_channel: ringChannelFor(entry.ringChannel) };
  const { error } = await supabase.from("device_tokens").upsert(row as never, { onConflict: "user_id,token" });
  if (error) throw error;
  return { ok: true };
}

/** On sign-out: this phone stops ringing for the person who left. */
export async function forgetPushDevice(supabase: Client, userId: string, token: string): Promise<{ ok: boolean }> {
  const { error } = await supabase.from("device_tokens").delete().eq("user_id", userId).eq("token", token);
  if (error) throw error;
  // Signed out here: colleagues who call are told the person is offline, unless they are still on another device,
  // whose next sign of life shows them online again.
  const now = new Date().toISOString();
  await supabase.from("user_presence").update({ status: "offline", last_seen: now, updated_at: now }).eq("user_id", userId);
  return { ok: true };
}

/**
 * Rings or alerts the phones of these people. It never throws and never holds up the call or message that
 * caused it: a phone that cannot be reached is skipped, and one Firebase no longer knows is forgotten.
 */
export async function pushToPeople(userIds: string[], note: PushNote): Promise<{ sent: number }> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["FIREBASE_MESSAGING_API_KEY"];
  const people = [...new Set(userIds)];
  if (!lovableKey || !connectionKey || people.length === 0) return { sent: 0 };
  let sent = 0;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const found = await supabaseAdmin.from("device_tokens").select("*").in("user_id", people).eq("app", APP);
    const phones = found.data as { token: string; ring_channel?: string | null }[] | null;
    if (found.error || !phones) return { sent: 0 };
    await Promise.all(
      phones.map(async ({ token, ring_channel }) => {
        try {
          const response = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
            method: "POST",
            headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey, "Content-Type": "application/json" },
            body: JSON.stringify(pushMessage(token, note, ringChannelFor(ring_channel))),
            signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          });
          if (response.ok) {
            sent += 1;
            return;
          }
          const body = await response.text();
          console.error(`Push not delivered [${response.status}]: ${body.slice(0, 300)}`);
          if (tokenIsStale(response.status, body)) await supabaseAdmin.from("device_tokens").delete().eq("token", token);
        } catch (failure) {
          console.error("Push not delivered:", failure instanceof Error ? failure.message : failure);
        }
      }),
    );
  } catch (failure) {
    console.error("Push not sent:", failure instanceof Error ? failure.message : failure);
  }
  return { sent };
}
