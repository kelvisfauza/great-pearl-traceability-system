import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { createStaffAccount } from "@/lib/api.gen";
import { signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

const PASSWORD_MIN = 8;

// An administrator makes a new staff sign-in: the details are emailed to the person, who then fills in their own.
export default function HrUserNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [position, setPosition] = useState("");
  const [department, setDepartment] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;

  const create = async () => {
    if (busy) return;
    if (name.trim().length < 2) return setProblem("Enter the person's full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setProblem("Enter a working email address: the sign-in details are sent there.");
    if (position.trim().length < 2) return setProblem("Enter the person's position.");
    if (department.trim().length < 2) return setProblem("Enter the person's department.");
    if (password && password.length < PASSWORD_MIN) return setProblem(`The password needs at least ${PASSWORD_MIN} characters, or leave it empty for the system to make one.`);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await createStaffAccount({ name: name.trim(), email: email.trim(), phone: phone.trim(), position: position.trim(), department: department.trim(), ...(password ? { password } : {}) });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setPassword("");
      setMade(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not tell whether the account was created. Check User accounts before trying again, so the person is not created twice.");
    } finally {
      setBusy(false);
    }
  };

  const label = (text: string) => <Text className="mt-item font-body-medium text-sm">{text}</Text>;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Create a new user", headerBackTitle: "Back" }} />
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group }]}>
          {made ? (
            <View>
              <View accessibilityRole="alert" className="rounded-card bg-primary/10 p-inset">
                <Text>{made}</Text>
              </View>
              <Text variant="caption" className="mt-stack">
                The new account can open no department yet. Give it access under IT Department, User accounts.
              </Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Done
              </Button>
              <Button variant="ghost" className="mt-stack min-h-[48px]" onPress={() => { setMade(null); setName(""); setEmail(""); setPhone(""); setPosition(""); }}>
                Create another user
              </Button>
            </View>
          ) : (
            <View>
              <Text variant="caption">The sign-in details are emailed to the person, and a text asks them to check their email. At first sign-in they fill in their own details for you to approve.</Text>
              {label("Full name")}
              <Input className="mt-inline" accessibilityLabel="Full name" value={name} onChangeText={setName} autoCapitalize="words" editable={!busy} />
              {label("Email")}
              <Input className="mt-inline" accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" editable={!busy} />
              {label("Phone number (optional)")}
              <Input className="mt-inline" accessibilityLabel="Phone number" value={phone} onChangeText={setPhone} placeholder="0772000111" keyboardType="phone-pad" editable={!busy} />
              {label("Position")}
              <Input className="mt-inline" accessibilityLabel="Position" value={position} onChangeText={setPosition} autoCapitalize="words" editable={!busy} />
              {label("Department")}
              <Input className="mt-inline" accessibilityLabel="Department" value={department} onChangeText={setDepartment} autoCapitalize="words" editable={!busy} />
              {label("Password (optional)")}
              <Input className="mt-inline" accessibilityLabel="Password" value={password} onChangeText={setPassword} placeholder="Leave empty and the system makes one" autoCapitalize="none" autoCorrect={false} editable={!busy} />
              {problem ? (
                <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
                  <Text className="text-destructive">{problem}</Text>
                </View>
              ) : null}
              <View className="mt-group">
                {busy ? (
                  <View accessibilityRole="progressbar" accessibilityLabel="Creating the account" className="min-h-[48px] items-center justify-center rounded-control bg-primary/80">
                    <ActivityIndicator color={colors.primaryForeground} />
                  </View>
                ) : (
                  <Button className="min-h-[48px]" onPress={() => void create()}>
                    Create user and send details
                  </Button>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
