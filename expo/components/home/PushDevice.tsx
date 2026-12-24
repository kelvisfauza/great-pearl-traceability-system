import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { openSentApproval } from "@/components/home/ApprovalPrompt";
import { useToast } from "@/components/ui/Toast";
import { lockCallAllowed, openLockCallSetting } from "@/lib/lock-call";
import { useNotificationPermission } from "@/lib/os/notifications";
import { registerThisPhone, watchPushAddress } from "@/lib/push";
import { listenForReplies } from "@/lib/reply-task";
import { useStaffSession } from "@/lib/staff-session";

/**
 * Lets calls and messages reach this phone while the app is closed: once a person is signed in and has allowed
 * notifications, the phone's push address is saved for them. A tap on a message alert opens that conversation
 * (ChatAlerts); a tap on a ringing call opens the app, where the call is waiting to be answered.
 */
const LOCK_ASKED_KEY = "lock-call-asked";
const LOCK_ASK_TIMES = 3;

export function PushDevice() {
  const { phase } = useStaffSession();
  const { allowed, state, ask } = useNotificationPermission();
  const askedToRing = useRef(false);
  const router = useRouter();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const opened = useRef<string | null>(null);
  const askedForLockScreen = useRef(false);
  const toast = useToast();

  // Every signed-in person is asked once per run, not only approvers: without notifications the phone has no
  // saved address, and colleagues who call are told the person is offline whenever the app is not in front.
  useEffect(() => {
    if (!ready || Platform.OS === "web" || state !== "undetermined" || askedToRing.current) return;
    askedToRing.current = true;
    void ask().catch(() => undefined);
  }, [ready, state, ask]);

  useEffect(() => {
    if (!ready || !allowed) return;
    void registerThisPhone();
    listenForReplies();
    const stopWatching = watchPushAddress();
    // Said again each time the app comes back to the front, in case the server no longer holds the address.
    const front = AppState.addEventListener("change", (next) => {
      if (next === "active") void registerThisPhone(true);
    });
    return () => {
      front.remove();
      stopWatching();
    };
  }, [ready, allowed]);

  // Newer Android phones ask before an app may open a screen over the lock. Without it a call on a locked
  // phone shows only as an alert, so the person is pointed to the setting, a few times at most.
  useEffect(() => {
    if (!ready || !allowed || askedForLockScreen.current) return;
    askedForLockScreen.current = true;
    void (async () => {
      if ((await lockCallAllowed()) !== false) return;
      const asked = Number(await AsyncStorage.getItem(LOCK_ASKED_KEY).catch(() => null)) || 0;
      if (asked >= LOCK_ASK_TIMES) return;
      await AsyncStorage.setItem(LOCK_ASKED_KEY, String(asked + 1)).catch(() => undefined);
      toast.show({ message: "Allow full-screen alerts so a call shows on your locked phone.", symbol: "phone", action: { label: "Allow", onPress: openLockCallSetting }, duration: 9000 });
    })();
  }, [ready, allowed, toast]);

  useEffect(() => {
    if (!ready || Platform.OS === "web") return;
    const open = (response: Notifications.NotificationResponse | null) => {
      // Only a tap on the alert itself; its buttons (Reply, Answer) are handled where they belong.
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || opened.current === response.notification.request.identifier) return;
      const data = response.notification.request.content.data as Record<string, unknown> | null;
      // An approval started on the website: its screen opens here to finish it.
      if (data?.["type"] === "approval" && typeof data["ref"] === "string") {
        opened.current = response.notification.request.identifier;
        openSentApproval(router, data["ref"]);
        return;
      }
    };
    // The alert that started the app, then any tapped while it runs.
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready, router]);

  return null;
}
