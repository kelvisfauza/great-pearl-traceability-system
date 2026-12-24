import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { passwordProblem } from "@/lib/password-rules";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

import { supabase } from "../integrations/supabase/client";

/**
 * A person changes their own password, as on the website's Settings. The current password is checked first, so
 * a phone left unlocked cannot be used to take the account; fingerprint sign-in, which keeps the old password,
 * is turned off and offered again at the next password sign-in.
 */
export default function SettingsPasswordScreen() {
  const { phase, quick } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  const email = phase.staff.email;

  const press = async () => {
    if (busy) return;
    const wrong = passwordProblem(current, next, again);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem(null);
    try {
      const check = await supabase.auth.signInWithPassword({ email, password: current });
      if (check.error) return setProblem(/invalid/i.test(check.error.message) ? "Your current password is not right." : "We could not check your current password. Check your connection and try again.");
      const change = await supabase.auth.updateUser({ password: next });
      if (change.error) return setProblem("We could not change your password. Check your connection and try again.");
      const hadQuick = !!quick.readyFor;
      if (hadQuick) await quick.turnOff().catch(() => undefined);
      success();
      setCurrent("");
      setNext("");
      setAgain("");
      setDone(hadQuick ? "Your password is changed. Fingerprint or face sign-in is off until you next sign in with the new password." : "Your password is changed. Use it the next time you sign in, here and on the website.");
    } catch {
      setProblem("We could not change your password. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Change password", headerBackTitle: "Settings" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {done ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done}</Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Back to Settings
              </Button>
            </View>
          ) : (
            <View className="gap-item">
              <View>
                <Text variant="caption">Current password</Text>
                <Input accessibilityLabel="Current password" className="mt-inline" secureTextEntry autoCapitalize="none" autoCorrect={false} value={current} onChangeText={setCurrent} />
              </View>
              <View>
                <Text variant="caption">New password</Text>
                <Input accessibilityLabel="New password" className="mt-inline" secureTextEntry autoCapitalize="none" autoCorrect={false} value={next} onChangeText={setNext} />
                <Text variant="caption" className="mt-inline">
                  At least 6 characters.
                </Text>
              </View>
              <View>
                <Text variant="caption">New password again</Text>
                <Input accessibilityLabel="New password again" className="mt-inline" secureTextEntry autoCapitalize="none" autoCorrect={false} value={again} onChangeText={setAgain} />
              </View>
            </View>
          )}
        </ScrollView>
        {!done ? <PinnedBar label="Change password" busy={busy} problem={problem} onPress={() => void press()} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}
