import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useNotificationPermission } from "@/lib/os/notifications";
import { registerThisPhone, watchPushAddress } from "@/lib/push";
import { useStaffSession } from "@/lib/staff-session";

/**
 * Lets calls and messages reach this phone while the app is closed: once a person is signed in and has allowed
 * notifications, the phone's push address is saved for them. A tap on a message alert opens that conversation;
 * a tap on a ringing call opens the app, where the call is waiting to be answered.
 */
export function PushDevice() {
  const { phase } = useStaffSession();
  const { allowed } = useNotificationPermission();
  const router = useRouter();
  const ready = phase.kind === "ready";
  const opened = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !allowed) return;
    void registerThisPhone();
    return watchPushAddress();
  }, [ready, allowed]);

  useEffect(() => {
    if (!ready || Platform.OS === "web") return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || opened.current === response.notification.request.identifier) return;
      const data = response.notification.request.content.data as Record<string, unknown> | null;
      if (data?.["type"] !== "message" || typeof data["conversationId"] !== "string") return;
      opened.current = response.notification.request.identifier;
      router.push({ pathname: "/message-thread", params: { id: data["conversationId"] } });
    };
    // The alert that started the app, then any tapped while it runs.
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready, router]);

  return null;
}
