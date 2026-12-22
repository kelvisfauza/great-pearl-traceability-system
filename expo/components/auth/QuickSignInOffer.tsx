import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useStaffSession } from "@/lib/staff-session";
import { useThemeColors } from "@/lib/theme";

/** Shown once, right after a password sign-in on an approved phone: turn on fingerprint or face sign-in, or skip. */
export function QuickSignInOffer() {
  const { quick } = useStaffSession();
  const colors = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const saved = await quick.turnOn().catch(() => false);
    setBusy(false);
    if (!saved) setProblem("It was not turned on. Try again, or skip for now.");
  }

  return (
    <AuthShell>
      <Text variant="title">Sign in faster next time</Text>
      <Text variant="caption" className="mt-inline">
        Use your fingerprint or face on this phone instead of typing your email and password. It also confirms your
        approvals. Your password stays locked on this phone only.
      </Text>

      {problem ? (
        <View accessibilityLiveRegion="polite" className="mt-inset rounded-control bg-destructive/10 p-item">
          <Text className="text-[15px] leading-[21px] text-destructive">{problem}</Text>
        </View>
      ) : null}

      <View className="mt-margin gap-inline">
        {busy ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Turning on" className="min-h-[48px] items-center justify-center rounded-control bg-primary/80">
            <ActivityIndicator color={colors.primaryForeground} />
          </View>
        ) : (
          <Button className="min-h-[48px]" onPress={() => void turnOn()}>
            Turn on
          </Button>
        )}
        <Button variant="ghost" className="min-h-[48px]" onPress={() => void quick.skip()}>
          Skip
        </Button>
      </View>
    </AuthShell>
  );
}
