import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

/**
 * Approvals and releases of money are finished on the approver's phone. Call this first from an approve or
 * release button: true means the request went to the phone (or must be opened there) and the website must
 * stop; false only for a kind of request the phone cannot decide, which the website still handles.
 */
export async function finishOnPhone(refs: string[], title?: string): Promise<boolean> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return false;
    const answer = await fetch("/api/public/approval-prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ refs, ...(title ? { title: title.slice(0, 160) } : {}) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!answer.ok) throw new Error(`approval-prompt ${answer.status}`);
    const found = (await answer.json()) as { state?: string; message?: string };
    if (found.state === "website") return false;
    toast({ title: found.state === "sent" ? "Finish on your phone" : "Open the app on your phone", description: found.message || "Finish this approval in the Great Agro Coffee app." });
    return true;
  } catch (failure) {
    console.warn("[approval] could not send to phone", failure);
    toast({ title: "Not sent to your phone", description: "We could not send this approval to your phone. Check your connection and try again, or open Approvals in the app.", variant: "destructive" });
    return true;
  }
}

export const phoneRefs = (id: string) => [`request:${id}`, `payout:${id}`];
