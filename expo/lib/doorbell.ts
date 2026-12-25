import { useEffect, useRef } from "react";

import { supabase } from "../integrations/supabase/client";

/**
 * The doorbell: the server nudges this person the moment a message or call of theirs changes, so the app asks
 * for the news at once instead of waiting for its next look. A nudge carries no data, and one that is missed
 * costs nothing: every screen still looks by itself on a timer and when the app comes forward.
 */
export type DoorbellEvent = "messages_changed" | "call_sessions_changed" | "group_call_participants_changed" | "approval_prompts_changed" | "notifications_changed" | "loan_repayment_requests_changed";
// Installed apps listen for these names: add a new one beside them, never rename one.
const EVENTS: DoorbellEvent[] = ["messages_changed", "call_sessions_changed", "group_call_participants_changed", "approval_prompts_changed", "notifications_changed", "loan_repayment_requests_changed"];
const listeners = new Map<DoorbellEvent, Set<() => void>>();

function ring(event: DoorbellEvent) {
  for (const listener of listeners.get(event) ?? []) listener();
}

/** Listens on the signed-in person's own topic; the returned function stops listening. */
export function openDoorbell(userId: string): () => void {
  let closed = false;
  let channel: ReturnType<typeof supabase.channel> | null = null;
  void (async () => {
    try {
      await supabase.realtime.setAuth();
      if (closed) return;
      const made = supabase.channel(`user:${userId}`, { config: { private: true } });
      channel = made;
      for (const event of EVENTS) made.on("broadcast", { event }, () => ring(event));
      // Nudges sent while the connection was down are never replayed, so joining again asks for everything once.
      made.subscribe((status) => {
        if (status === "SUBSCRIBED") for (const event of EVENTS) ring(event);
      });
    } catch {
      // Without the doorbell the app still looks by itself.
    }
  })();
  return () => {
    closed = true;
    if (channel) void supabase.removeChannel(channel);
  };
}

/** Runs the handler whenever this person is nudged about the event. */
export function useDoorbell(event: DoorbellEvent, handler: () => void) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const listener = () => latest.current();
    const set = listeners.get(event) ?? new Set<() => void>();
    listeners.set(event, set);
    set.add(listener);
    return () => void set.delete(listener);
  }, [event]);
}
