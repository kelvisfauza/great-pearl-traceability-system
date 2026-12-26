import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, payApprovalPart } from "@/lib/api.gen";
import { loadApprovals } from "@/lib/approvals-store";
import { signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { PART_METHOD_WORDS, partProblem, partSends, pickedPart, typedAmount } from "@/lib/pay-part";
import { confirmOnPhone } from "@/lib/quick-signin";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

/** Finance pays part of an approved payment, or the balance left on it. */
export default function PartPaymentScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [part] = useState(pickedPart);
  const [amountText, setAmountText] = useState("");
  const [method, setMethod] = useState<string | null>(part && part.methods.length === 1 ? (part.methods[0] ?? null) : null);
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Set once a payment was asked for and its result is not known: nothing more is sent from this screen.
  const [unknown, setUnknown] = useState<string | null>(null);
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  if (!part) return <Redirect href="/approvals" />;

  const amount = typedAmount(amountText);
  const sends = method !== null && partSends(method);
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setProblem(null);
    setConfirming(false);
  };

  const review = () => {
    const found = partProblem({ amountText, balance: part.balance, method, phone, hasSavedPhone: part.hasSavedPhone });
    if (found) return setProblem(found);
    setProblem(null);
    setConfirming(true);
  };

  const pay = async () => {
    if (busy || amount === null || !method) return;
    setBusy(true);
    setProblem(null);
    try {
      const confirmed = await confirmOnPhone(phase.staff.email, "Confirm to release this money");
      if (confirmed === "cancelled") return setProblem("Confirm with your fingerprint or face to pay.");
      const typed = phone.trim();
      const answer = await payApprovalPart({
        ref: part.ref,
        amount,
        method: method as "yo" | "gosentepay" | "cash" | "bank",
        shownBalance: part.balance,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(sends && typed ? { phone: typed } : {}),
      });
      if (answer.state === "refused") {
        setConfirming(false);
        return setProblem(answer.message);
      }
      if (answer.state !== "done") {
        setConfirming(false);
        return setUnknown(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 9000 });
      loadApprovals(true).catch(() => undefined);
      if (router.canGoBack()) router.back();
      else router.replace("/approvals");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setConfirming(false);
      // After a payment was asked for, an answer that never arrived may still have paid.
      setUnknown(
        error instanceof ApiError && error.status === 403
          ? "Your account may not record payments. Nothing was paid."
          : "We could not tell whether this payment went through. Do not pay it again: check the Payment Tracker first.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: part.paid > 0 ? "Pay balance" : "Pay part", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        <Text variant="caption">{part.title}</Text>
        <Text accessibilityRole="header" className="mt-inline font-body-semibold text-lg">
          {part.payee}
        </Text>
        <Text variant="caption" className="mt-group">
          Balance left
        </Text>
        <Text accessibilityLabel={`Balance left ${ugx(part.balance)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44, fontVariant: ["tabular-nums"] }}>
          {ugx(part.balance)}
        </Text>
        <Text variant="caption" className="mt-inline" style={{ fontVariant: ["tabular-nums"] }}>
          Paid {ugx(part.paid)} of {ugx(part.total)}
        </Text>

        {unknown ? (
          <View accessibilityRole="alert" className="mt-group rounded-card bg-card p-inset">
            <Text className="font-body-semibold">{unknown}</Text>
            <Button className="mt-item min-h-[48px]" onPress={() => router.replace("/payment-tracker")}>
              Open the Payment Tracker
            </Button>
          </View>
        ) : (
          <>
            <Text className="mb-stack mt-group font-body-medium">Amount to pay now</Text>
            <View className="flex-row gap-stack">
              <View className="flex-1">
                <Input accessibilityLabel="Amount to pay now, in shillings" keyboardType="number-pad" inputMode="numeric" placeholder="e.g. 30,000" value={amountText} onChangeText={edit(setAmountText)} />
              </View>
              <Button variant="tinted" className="min-h-[48px]" onPress={() => edit(setAmountText)(String(part.balance))}>
                Full balance
              </Button>
            </View>

            <Text className="mb-stack mt-group font-body-medium">How it is paid</Text>
            <Choice label="How it is paid" wrap value={method} onChange={edit(setMethod)} options={part.methods.map((value) => ({ value, label: PART_METHOD_WORDS[value] ?? "Other" }))} />

            {sends ? (
              <>
                <Text className="mb-stack mt-group font-body-medium">Mobile money number</Text>
                {part.canChangePhone ? (
                  <>
                    <Input accessibilityLabel="Mobile money number" keyboardType="phone-pad" inputMode="tel" placeholder={part.phone ?? "e.g. 0772 123456"} value={phone} onChangeText={edit(setPhone)} />
                    <Text variant="caption" className="mt-inline">
                      {part.hasSavedPhone ? `Leave empty to send to the saved number${part.phone ? `, ${part.phone}` : ""}. A different number is recorded with your name.` : "No number is saved. The one you type is recorded with your name."}
                    </Text>
                  </>
                ) : (
                  <Text>{part.phone ?? "The number recorded on the paper form"}</Text>
                )}
              </>
            ) : null}

            <Text className="mb-stack mt-group font-body-medium">Reference (optional)</Text>
            <Input accessibilityLabel="Reference" placeholder="Receipt or transfer reference" autoCorrect={false} value={reference} onChangeText={edit(setReference)} />
            <Text variant="caption" className="mt-group">
              {sends ? "The money is sent as soon as you confirm, and cannot be taken back." : "Record only money you have actually handed over."} The payee, the approver and Procurement are told
              about every part.
            </Text>
          </>
        )}
      </ScrollView>

      {unknown ? null : (
        <View
          onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
          className="border-t-hairline border-border bg-background"
          style={{ paddingTop: space.item, paddingBottom: insets.bottom + space.item, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }}
        >
          <View style={readable}>
            {problem ? (
              <Text accessibilityRole="alert" className="mb-item text-destructive">
                {problem}
              </Text>
            ) : null}
            {confirming && amount !== null && method ? (
              <>
                <Text className="mb-item">
                  {sends ? "Send" : "Record"} {ugx(amount)} to {part.payee}
                  {sends ? ` on ${phone.trim() || part.phone || "the saved number"}` : ""}? {amount >= part.balance ? "This pays it in full." : `${ugx(part.balance - amount)} will be left.`}
                </Text>
                <View className="flex-row gap-stack">
                  <Button variant="ghost" className="min-h-[52px] flex-1" disabled={busy} onPress={() => setConfirming(false)}>
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Yes, pay ${ugx(amount)}`}
                    accessibilityState={{ disabled: busy, busy }}
                    disabled={busy}
                    onPress={() => void pay()}
                    className="min-h-[52px] flex-[2] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <Text className="font-body-semibold text-primary-foreground">Yes, pay {ugx(amount)}</Text>}
                  </Pressable>
                </View>
              </>
            ) : (
              <Button className="min-h-[52px]" onPress={review}>
                Review payment
              </Button>
            )}
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
