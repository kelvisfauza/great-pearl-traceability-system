import { useEffect, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { phoneCanConfirm, quickSignInSkippedBy, skipQuickSignIn } from "@/lib/quick-signin";
import { useStaffSession } from "@/lib/staff-session";

/** Fingerprint or face sign-in on this phone: whether it is on, turning it off, or asking to be offered it again. */
export function QuickSignInCard() {
  const { quick } = useStaffSession();
  const toast = useToast();
  const [skipped, setSkipped] = useState(false);
  const can = phoneCanConfirm();

  useEffect(() => {
    void quickSignInSkippedBy().then((who) => setSkipped(!!who));
  }, []);

  return (
    <View className="rounded-card bg-card p-inset">
      <Text className="font-body-medium">Fingerprint or face sign-in</Text>
      {quick.readyFor ? (
        <>
          <Text variant="caption" className="mt-inline">
            On for {quick.readyFor}. It signs you in and confirms your approvals on this phone.
          </Text>
          <Button
            variant="tinted"
            className="mt-item min-h-[44px]"
            onPress={() => {
              void quick.turnOff().then(() => toast.show({ message: "Fingerprint sign-in is off on this phone." }));
            }}
          >
            Turn off
          </Button>
        </>
      ) : !can ? (
        <Text variant="caption" className="mt-inline">
          Not available here. Set up a fingerprint or face in this phone's own settings first.
        </Text>
      ) : (
        <>
          <Text variant="caption" className="mt-inline">
            Off. It is offered right after you sign in with your password on an approved phone.
          </Text>
          {skipped ? (
            <Button
              variant="tinted"
              className="mt-item min-h-[44px]"
              onPress={() => {
                void skipQuickSignIn(null).then(() => {
                  setSkipped(false);
                  toast.show({ message: "You will be asked the next time you sign in with your password." });
                });
              }}
            >
              Ask me at my next sign-in
            </Button>
          ) : null}
        </>
      )}
    </View>
  );
}
