import { Platform, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useNotificationPermission } from "@/lib/os/notifications";

/**
 * Whether this phone lets the app alert its owner, with the way to allow it and to choose which alerts
 * (calls, messages, approvals, system notifications, price reminders) sound and show over other apps.
 */
export function NotificationsCard() {
  const { state, allowed, ask, openSettings } = useNotificationPermission();
  if (Platform.OS === "web" || state === "unknown") return null;
  return (
    <View className="rounded-card bg-card p-inset">
      <Text className="font-body-medium">Notifications on this phone</Text>
      {allowed ? (
        <>
          <Text variant="caption" className="mt-inline">
            On. Calls, messages, waiting approvals and system notifications show on your screen, also over other apps. You can answer a message from its alert.
          </Text>
          <Button variant="tinted" className="mt-item min-h-[44px]" onPress={() => void openSettings()}>
            Choose sounds and alerts
          </Button>
        </>
      ) : (
        <>
          <Text variant="caption" className="mt-inline">
            Off. This phone will not ring or show messages and notifications while the app is closed, and colleagues who call are told you are offline.
          </Text>
          <Button className="mt-item min-h-[44px]" onPress={() => void (state === "undetermined" ? ask() : openSettings())}>
            {state === "undetermined" ? "Allow notifications" : "Allow in phone settings"}
          </Button>
        </>
      )}
    </View>
  );
}
