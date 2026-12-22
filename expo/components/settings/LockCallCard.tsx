import { useEffect, useState } from "react";
import { AppState, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { lockCallAllowed, openLockCallSetting } from "@/lib/lock-call";

/**
 * Whether a call can open its screen on this phone while it is locked, with the way to allow it.
 * Shown only on Android phones whose installed app can do it.
 */
export function LockCallCard() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let gone = false;
    const check = () => void lockCallAllowed().then((answer) => !gone && setAllowed(answer));
    check();
    // Checked again on the way back from the phone's own settings.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      gone = true;
      subscription.remove();
    };
  }, []);

  if (allowed === null) return null;
  return (
    <View className="rounded-card bg-card p-inset">
      <Text className="font-body-medium">Calls on a locked phone</Text>
      {allowed ? (
        <Text variant="caption" className="mt-inline">
          On. A call opens its screen with Answer and Decline while this phone is locked.
        </Text>
      ) : (
        <>
          <Text variant="caption" className="mt-inline">
            Off. This phone is not letting a call open its screen while locked, so you only get the alert. Allow full-screen alerts for this app.
          </Text>
          <Button variant="tinted" className="mt-item min-h-[44px]" onPress={openLockCallSetting}>
            Allow in phone settings
          </Button>
        </>
      )}
    </View>
  );
}
