import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { alerts } from "@/lib/alerts";
import { listMyNotifications } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { newNotice, setNoticeCount } from "@/lib/notice-count";
import { useStaffSession } from "@/lib/staff-session";

const CHECK_EVERY = 120_000;

/**
 * While the app is open, shows a system notification the moment it is saved for this person, and keeps the
 * unread number on the home screen current. A closed phone gets the same notification as an alert from the server;
 * a tap on it opens the Notifications list.
 */
export function NoticeAlerts() {
  const { phase } = useStaffSession();
  const router = useRouter();
  const toast = useToast();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const seen = useRef<string[] | null>(null);
  const pathname = usePathname();
  const reading = useRef(false);
  reading.current = pathname.startsWith("/notifications");

  const open = useCallback(() => router.push("/notifications"), [router]);
  alerts.useAction("notice", open);
  const checkNow = useRef<() => void>(() => undefined);
  useDoorbell("notifications_changed", () => checkNow.current());

  useEffect(() => {
    seen.current = null;
    setNoticeCount(0);
    if (!ready) return;
    let stopped = false;
    const check = async () => {
      if (AppState.currentState !== "active") return;
      let list: Awaited<ReturnType<typeof listMyNotifications>>;
      try {
        list = await listMyNotifications();
      } catch {
        return;
      }
      if (stopped) return;
      setNoticeCount(list.unread);
      const fresh = newNotice(seen.current, list.notices);
      seen.current = list.notices.map((notice) => notice.id);
      if (!fresh || reading.current) return;
      toast.show({ message: fresh.title, symbol: "bell", action: { label: "Open", onPress: open }, duration: 8000 });
    };
    void check();
    checkNow.current = () => void check();
    const timer = setInterval(() => void check(), CHECK_EVERY);
    const subscription = AppState.addEventListener("change", (state) => state === "active" && void check());
    return () => {
      stopped = true;
      checkNow.current = () => undefined;
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, email, open, toast]);

  return null;
}
