import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { takeApprovalPrompt } from "@/lib/api.gen";
import { loadApprovals } from "@/lib/approvals-store";
import { useDoorbell } from "@/lib/doorbell";
import { impact } from "@/lib/haptics";
import { useStaffSession } from "@/lib/staff-session";

// The timer is only the fallback for a missed nudge.
const CHECK_EVERY = 60_000;
const SAME_FOR_MS = 60_000;
let last: { ref: string; at: number } | null = null;

/** Opens the request's screen once, however the news arrived (the nudge, a tapped alert, or the timer). */
export function openSentApproval(router: ReturnType<typeof useRouter>, ref: string) {
  const now = Date.now();
  if (last && last.ref === ref && now - last.at < SAME_FOR_MS) return;
  last = { ref, at: now };
  // The list is read again first, so the request is there when its screen opens.
  void loadApprovals(true)
    .catch(() => undefined)
    .then(() => router.push({ pathname: "/approval", params: { ref } }));
}

/**
 * An approval started on the website is finished here: the moment it is sent, this phone opens the request's
 * screen by itself, where the person approves it (and pays, where it releases money).
 */
export function ApprovalPrompt() {
  const { phase, quick } = useStaffSession();
  const router = useRouter();
  const toast = useToast();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly && !quick.offered;
  const asking = useRef(false);

  const check = useCallback(async () => {
    if (!ready || asking.current || AppState.currentState !== "active") return;
    asking.current = true;
    try {
      const { prompt } = await takeApprovalPrompt();
      if (!prompt) return;
      impact();
      toast.show({ message: `Finish your approval: ${prompt.title ?? "a request"}`, symbol: "bell.badge", duration: 6000 });
      openSentApproval(router, prompt.ref);
    } catch {
      // Tried again at the next nudge or look; the request also stays in the Approvals list.
    } finally {
      asking.current = false;
    }
  }, [ready, router, toast]);

  useDoorbell("approval_prompts_changed", () => void check());

  useEffect(() => {
    if (!ready) return;
    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, check]);

  return null;
}
