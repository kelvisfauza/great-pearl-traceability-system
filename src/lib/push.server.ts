import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { applePushReady, sendApplePushes } from "./apple-push.server";
import { appleCallPush, applePush, appleTokenIsStale, pushMessage, ringChannelFor, splitIphones, tokenIsStale, type PushNote } from "./pushNote";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";
// The phone app made for this project; the older app's addresses are left to the older sender.
const APP = "expo";
const SEND_TIMEOUT_MS = 5000;

/** Saves this phone's push address for the signed-in person, and takes it away from anyone who used the phone before. */
export async function registerPushDevice(supabase: Client, userId: string, entry: { token: string; platform: "android" | "ios"; ringChannel?: string | undefined; voipToken?: string | undefined }): Promise<{ ok: boolean }> {
  await requireActiveStaff(supabase, userId);
  // An iPhone is kept only once it can be rung: a saved phone makes its owner "away" to callers, who would
  // then wait through a ring that never reaches it. The phone asks again each time the app comes to the front.
  if (entry.platform === "ios" && !(await applePushReady())) return { ok: false };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // One phone rings for one person: the last to sign in on it.
  await supabaseAdmin.from("device_tokens").delete().eq("token", entry.token).neq("user_id", userId);
  // An iPhone's calling address (it opens the phone's own call screen) follows the same rule.
  const calling = entry.platform === "ios" && entry.voipToken ? entry.voipToken.toLowerCase() : null;
  if (calling) await supabaseAdmin.from("device_tokens").update({ voip_token: null }).eq("voip_token", calling).neq("user_id", userId);
  // ring_channel: which ringtone this installed app has, so an updated app rings with the louder one.
  const row = { user_id: userId, token: entry.token, platform: entry.platform, app: APP, ring_channel: ringChannelFor(entry.ringChannel), voip_token: calling };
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
 * Rings or alerts the phones of these people: iPhones through Apple, the rest through Firebase. It never throws and never holds up the call or message that
 * caused it: a phone that cannot be reached is skipped, and one Firebase or Apple no longer knows is forgotten.
 */
export async function pushToPeople(userIds: string[], note: PushNote): Promise<{ sent: number }> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["FIREBASE_MESSAGING_API_KEY"];
  const people = [...new Set(userIds)];
  if (people.length === 0) return { sent: 0 };
  let sent = 0;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const found = await supabaseAdmin.from("device_tokens").select("*").in("user_id", people).eq("app", APP);
    const phones = found.data as { token: string; platform?: string | null; ring_channel?: string | null; voip_token?: string | null }[] | null;
    if (found.error || !phones) return { sent: 0 };
    const forget = (token: string) => supabaseAdmin.from("device_tokens").delete().eq("token", token);
    // iPhones are reached through Apple, in one request for all of them; every other phone through Firebase.
    // A call goes to an iPhone's own call screen where the installed app has one, and as a ringing alert otherwise.
    const iphones = splitIphones(phones.filter((phone) => phone.platform === "ios"), note);
    const apple = async () => {
      const alertTo = iphones.alert.map((phone) => phone.token);
      if (note.kind === "call" && iphones.callScreen.length > 0) {
        const answers = await sendApplePushes(iphones.callScreen.map((phone) => phone.voip_token ?? ""), appleCallPush(note));
        for (const phone of iphones.callScreen) {
          const answer = answers.find((one) => one.token === phone.voip_token);
          if (answer?.ok) {
            sent += 1;
            continue;
          }
          console.error(`iPhone call screen not reached [${answer?.status ?? 0}]: ${answer?.reason ?? "no answer"}`);
          // A calling address Apple no longer knows is dropped; the phone itself stays saved and gets the alert.
          if (answer && appleTokenIsStale(answer.status, answer.reason)) await supabaseAdmin.from("device_tokens").update({ voip_token: null }).eq("token", phone.token);
          // The call screen could not be reached: the phone still rings, with the alert.
          alertTo.push(phone.token);
        }
      }
      for (const answer of await sendApplePushes(alertTo, applePush(note))) {
        if (answer.ok) sent += 1;
        else {
          console.error(`iPhone push not delivered [${answer.status}]: ${answer.reason}`);
          if (appleTokenIsStale(answer.status, answer.reason)) await forget(answer.token);
        }
      }
    };
    await Promise.all([
      apple(),
      ...phones.filter((phone) => phone.platform !== "ios").map(async ({ token, ring_channel }) => {
        try {
          if (note.kind === "callOver" || !lovableKey || !connectionKey) return;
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
          if (tokenIsStale(response.status, body)) await forget(token);
        } catch (failure) {
          console.error("Push not delivered:", failure instanceof Error ? failure.message : failure);
        }
      }),
    ]);
  } catch (failure) {
    console.error("Push not sent:", failure instanceof Error ? failure.message : failure);
  }
  return { sent };
}
