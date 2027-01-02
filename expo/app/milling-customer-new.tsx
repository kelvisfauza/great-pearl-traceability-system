import * as Crypto from "expo-crypto";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, addMillingCustomer } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillingsOrZero } from "@/lib/money-form";
import { discard, findKept, keep } from "@/lib/offline/outbox";
import { isOffline } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

export default function MillingCustomerNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  // Opened from Kept on this phone: the customer as typed, under its own sending number.
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const [kept] = useState(() => {
    const item = draft ? findKept(draft) : null;
    return item?.kind === "millingCustomer" ? item : null;
  });
  const was = kept?.entry;
  const opId = useRef(kept?.id ?? Crypto.randomUUID());
  const [name, setName] = useState(was?.name ?? "");
  const [phone, setPhone] = useState(was?.phone ?? "");
  const [address, setAddress] = useState(was?.address ?? "");
  const [opening, setOpening] = useState(was?.openingBalance ? String(was.openingBalance) : "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;

  const save = async () => {
    if (busy) return;
    if (!name.trim()) return setProblem("Enter the customer's full name.");
    const openingBalance = parseShillingsOrZero(opening);
    if (openingBalance === null) return setProblem("Enter the opening balance in whole shillings, or leave it empty.");
    setBusy(true);
    setProblem(null);
    const entry = {
      name: name.trim(),
      openingBalance,
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
    };
    try {
      const answer = await addMillingCustomer({ ...entry, opId: opId.current });
      if (!answer.ok) return setProblem(answer.message);
      discard(opId.current);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      if (router.canGoBack()) router.back();
      else router.replace("/milling");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      if (isOffline(error)) {
        // No connection: the customer stays on this phone and is added later, once.
        const stored = keep({
          id: opId.current,
          kind: "millingCustomer",
          state: "waiting",
          title: entry.name,
          detail: entry.phone ?? "No phone number",
          createdAt: kept?.createdAt ?? new Date().toISOString(),
          message: null,
          entry,
        });
        if (!stored) return setProblem("We could not keep the customer on this phone. Check your connection and try again.");
        success();
        toast.show({ message: "No connection. Kept on this phone; hulling can be recorded for them once they are added.", duration: 7000 });
        if (router.canGoBack()) router.back();
        else router.replace("/milling");
        return;
      }
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account can view Milling but cannot add customers."
          : "We could not tell whether the customer was saved. Search the customers before adding them again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, input: React.ReactNode, hint?: string) => (
    <View>
      <Text className="mb-stack font-body-medium">{label}</Text>
      {input}
      {hint ? (
        <Text variant="caption" className="mt-inline">
          {hint}
        </Text>
      ) : null}
    </View>
  );
  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "New customer", headerBackTitle: "Milling" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <View className="gap-item">
          {field(
            "Full name",
            <Input accessibilityLabel="Full name" autoCapitalize="words" autoComplete="name" value={name} onChangeText={typing(setName)} />,
          )}
          {field(
            "Phone number",
            <Input
              accessibilityLabel="Phone number"
              placeholder="07XXXXXXXX"
              keyboardType="phone-pad"
              inputMode="tel"
              value={phone}
              onChangeText={typing(setPhone)}
            />,
            "Optional. Needed for mobile-money collection and the USSD menu.",
          )}
          {field(
            "Address",
            <Input accessibilityLabel="Address" placeholder="Optional" value={address} onChangeText={typing(setAddress)} />,
          )}
          {field(
            "Opening balance",
            <Input
              accessibilityLabel="Opening balance"
              placeholder="Leave empty if they owe nothing"
              keyboardType="number-pad"
              inputMode="numeric"
              value={opening}
              onChangeText={typing(setOpening)}
            />,
            "What the customer already owes the mill, if anything.",
          )}
        </View>
      </ScrollView>
      <PinnedBar label="Add customer" busy={busy} disabled={!name.trim()} problem={problem} onPress={() => void save()} />
    </KeyboardAvoidingView>
  );
}
