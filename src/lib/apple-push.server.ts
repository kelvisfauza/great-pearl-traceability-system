import type { AppleCallPush, ApplePush } from "./pushNote";

/**
 * Rings and alerts iPhones through Apple's push service. The sending itself is done by the send-call-push
 * service (its `apple` request, service key only), which holds the company's Apple push key and can speak to
 * Apple; this server cannot reach Apple directly.
 */
const SERVICE = "send-call-push";
/** How long "the key is saved" is trusted; "not saved" is asked again each time, so a new key works at once. */
const READY_FOR_MS = 10 * 60_000;

export interface AppleAnswer {
  token: string;
  ok: boolean;
  /** Apple's status; 0 means Apple was not reached. */
  status: number;
  reason: string;
}

interface ServiceAnswer {
  ok?: boolean;
  configured?: boolean;
  results?: AppleAnswer[];
}

async function ask(apple: Record<string, unknown>): Promise<ServiceAnswer | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.functions.invoke(SERVICE, { body: { apple } });
    if (error) {
      console.error("iPhone push service:", error.message);
      return null;
    }
    return (data ?? null) as ServiceAnswer | null;
  } catch (failure) {
    console.error("iPhone push service:", failure instanceof Error ? failure.message : failure);
    return null;
  }
}

// A plain fact that is the same for every request, so it is safe to keep between them.
let readyAt = 0;

/** Whether iPhones can be rung at all: until the Apple push key is saved, an iPhone's address is not kept. */
export async function applePushReady(): Promise<boolean> {
  if (Date.now() - readyAt < READY_FOR_MS) return true;
  const answer = await ask({ check: true });
  if (answer?.configured !== true) return false;
  readyAt = Date.now();
  return true;
}

/** Sends one alert to each of these iPhones in one go. Never throws; an iPhone with no answer was not reached. */
export async function sendApplePushes(addresses: string[], push: ApplePush | AppleCallPush): Promise<AppleAnswer[]> {
  if (addresses.length === 0) return [];
  const answer = await ask({ pushes: addresses.map((token) => ({ token, payload: push.payload, collapseId: push.collapseId, expiresIn: push.expiresIn, ...("voip" in push ? { voip: true } : {}) })) });
  if (answer?.configured === false) readyAt = 0;
  return answer?.results ?? [];
}
