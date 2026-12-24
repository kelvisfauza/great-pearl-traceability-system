import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { alerts } from "@/lib/alerts";
import { getStaffHome } from "@/lib/api.gen";
import { approvalAlert, waitingTotal } from "@/lib/approval-alert";
import { impact } from "@/lib/haptics";
import type { Planned } from "@/lib/os/notifications";
import { useStaffSession } from "@/lib/staff-session";

// How often the open app looks for new requests.
const CHECK_EVERY = 60_000;

/**
 * While an approver has the app open, looks for requests waiting for their decision and alerts them:
 * a message on screen, a knock, and a phone notification with sound when notifications are allowed.
 */
export function ApprovalAlerts() {
  const { phase } = useStaffSession();
  const router = useRouter();
  const toast = useToast();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const seen = useRef<number | null>(null);
  const [planned, setPlanned] = useState<Planned<"approval">[]>([]);

  const review = useCallback(() => router.push("/approvals"), [router]);

  alerts.useSchedule(planned);
  alerts.useAction("approval", review);

  useEffect(() => {
    // Another person signing in on this phone starts from nothing seen.
    seen.current = null;
    setPlanned([]);
    if (!ready) return;
    let stopped = false;

    const check = async () => {
      if (AppState.currentState !== "active") return;
      let waiting: number;
      try {
        waiting = waitingTotal((await getStaffHome()).approvalQueues);
      } catch {
        // A missed check is tried again at the next one; the session screens handle a refused account.
        return;
      }
      if (stopped) return;
      const message = approvalAlert(seen.current, waiting);
      seen.current = waiting;
      if (!message) return;
      impact();
      toast.show({ message, symbol: "bell.badge", action: { label: "Review", onPress: review }, duration: 8000 });
      // Delivered a moment later so the phone plays its notification sound while the app is open.
      setPlanned([
        { id: "waiting", kind: "approval", title: message, body: "Open to review and decide.", at: new Date(Date.now() + 1500) },
      ]);
    };

    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, email, review, toast]);

  return null;
}
