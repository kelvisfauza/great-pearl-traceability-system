import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, addSalesCustomer } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

export default function SalesCustomerNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [name, setName] = useState("");
  const [country, setCountry] = useState("Uganda");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;

  const save = async () => {
    if (busy) return;
    if (!name.trim()) return setProblem("Enter the customer's name.");
    if (!country.trim()) return setProblem("Enter the customer's country.");
    if (!email.trim()) return setProblem("Enter the customer's email address.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await addSalesCustomer({ name: name.trim(), country: country.trim(), email: email.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) });
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      if (router.canGoBack()) router.back();
      else router.replace("/sales-customers");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot add customers."
          : "We could not tell whether the customer was saved. Check the customers before adding them again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, input: React.ReactNode) => (
    <View>
      <Text className="mb-stack font-body-medium">{label}</Text>
      {input}
    </View>
  );
  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "New customer", headerBackTitle: "Customers" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        <View className="gap-item">
          {field("Customer name", <Input accessibilityLabel="Customer name" autoCapitalize="words" autoComplete="organization" value={name} onChangeText={typing(setName)} />)}
          {field("Country", <Input accessibilityLabel="Country" autoCapitalize="words" value={country} onChangeText={typing(setCountry)} />)}
          {field(
            "Email",
            <Input
              accessibilityLabel="Email"
              keyboardType="email-address"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              value={email}
              onChangeText={typing(setEmail)}
            />,
          )}
          {field(
            "Phone number",
            <Input accessibilityLabel="Phone number" placeholder="Optional" keyboardType="phone-pad" inputMode="tel" value={phone} onChangeText={typing(setPhone)} />,
          )}
        </View>
      </ScrollView>
      <PinnedBar label="Add customer" busy={busy} disabled={!name.trim()} problem={problem} onPress={() => void save()} />
    </KeyboardAvoidingView>
  );
}
