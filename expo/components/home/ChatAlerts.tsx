import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { alerts } from "@/lib/alerts";
import { getChatSummary } from "@/lib/api.gen";
import { unreadAlert } from "@/lib/call-signal";
import { sendAlertReply } from "@/lib/chat-reply";
import { useDoorbell } from "@/lib/doorbell";
import type { Planned } from "@/lib/os/notifications";
import { useStaffSession } from "@/lib/staff-session";

const CHECK_EVERY = 60_000;

/** While the app is open, tells a person when new messages arrive: on screen, and as a phone notification with sound. */
export function ChatAlerts() {
  const { phase } = useStaffSession();
  const router = useRouter();
  const toast = useToast();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const seen = useRef<number | null>(null);
  // Someone already reading their chats needs no alert laid over the message box.
  const pathname = usePathname();
  const reading = useRef(false);
  reading.current = pathname.startsWith("/message");
  const [planned, setPlanned] = useState<Planned<"message">[]>([]);

  const open = useCallback(() => router.push("/messages"), [router]);
  alerts.useSchedule(planned, { scope: "messages" });
  // A tap opens the conversation the alert is about; Reply sends what was typed without leaving the other app.
  alerts.useAction("message", (event) => {
    const chat = typeof event.data["conversationId"] === "string" ? event.data["conversationId"] : null;
    if (event.action === "reply") {
      if (chat) void sendAlertReply(event.key, chat, event.text ?? "");
      return;
    }
    if (chat) router.push({ pathname: "/message-thread", params: { id: chat } });
    else open();
  });
  const checkNow = useRef<() => void>(() => undefined);
  useDoorbell("messages_changed", () => checkNow.current());

  useEffect(() => {
    seen.current = null;
    setPlanned([]);
    if (!ready) return;
    let stopped = false;
    const check = async () => {
      if (AppState.currentState !== "active") return;
      let unread: number;
      try {
        // A muted chat's messages wait in the chat without an alert.
        const summary = await getChatSummary();
        unread = summary.loud ?? summary.unread;
      } catch {
        return;
      }
      if (stopped) return;
      const message = unreadAlert(seen.current, unread);
      seen.current = unread;
      if (!message || reading.current) return;
      toast.show({ message, symbol: "message", action: { label: "Open", onPress: open }, duration: 8000 });
      setPlanned([{ id: "unread", kind: "message", title: message, body: "Open Messages to read.", at: new Date(Date.now() + 1500) }]);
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
