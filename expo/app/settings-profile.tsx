import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getMySettings, updateMyProfile, type GetMySettingsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Profile = GetMySettingsOutput["profile"];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; profile: Profile };

export default function SettingsProfileScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const { profile } = await getMySettings();
      setState({ kind: "ready", profile });
      setPhone(profile.phone ?? "");
      setAddress(profile.address ?? "");
      setContact(profile.emergencyContact ?? "");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load your profile", "Settings") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const profile = state.kind === "ready" ? state.profile : null;

  const press = async () => {
    if (busy || !profile) return;
    // Only what was changed is sent, so an untouched field is never rewritten.
    const edit = {
      ...(phone.trim() !== (profile.phone ?? "") ? { phone: phone.trim() } : {}),
      ...(address.trim() !== (profile.address ?? "") ? { address: address.trim() } : {}),
      ...(contact.trim() !== (profile.emergencyContact ?? "") ? { emergencyContact: contact.trim() } : {}),
    };
    if (Object.keys(edit).length === 0) return setProblem("Nothing was changed.");
    if (edit.phone !== undefined && !/^(\+?256|0)?\d{9}$/.test(edit.phone.replace(/[\s-]/g, ""))) return setProblem("Enter your phone number as 10 digits, starting with 0.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await updateMyProfile(edit);
      setState({ kind: "ready", profile: answer.profile });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(failureWords(error, "save your profile", "your profile"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "My contact details", headerBackTitle: "Settings" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {state.kind === "loading" ? <View accessibilityLabel="Loading your profile" className="min-h-[220px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}
          {profile && done ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done}</Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Back to Settings
              </Button>
            </View>
          ) : null}
          {profile && !done ? (
            <View className="gap-item">
              <View>
                <Text variant="caption">Phone number</Text>
                <Input accessibilityLabel="Phone number" className="mt-inline" keyboardType="phone-pad" placeholder="e.g. 0772 000 000" value={phone} onChangeText={setPhone} maxLength={20} />
                <Text variant="caption" className="mt-inline">
                  Sign-in and withdrawal codes are sent to this number.
                </Text>
              </View>
              <View>
                <Text variant="caption">Address</Text>
                <Input accessibilityLabel="Address" className="mt-inline" placeholder="Where you live" value={address} onChangeText={setAddress} maxLength={200} />
              </View>
              <View>
                <Text variant="caption">Emergency contact</Text>
                <Input accessibilityLabel="Emergency contact" className="mt-inline" placeholder="Name and phone number" value={contact} onChangeText={setContact} maxLength={200} />
              </View>
            </View>
          ) : null}
        </ScrollView>
        {profile && !done ? <PinnedBar label="Save" busy={busy} problem={problem} onPress={() => void press()} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}
