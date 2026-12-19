import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { ApiError, checkMyDeposit, startMyDeposit } from "@/lib/api.gen";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { parseShillings } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";
import { closeVault, touchVault, vaultIsOpen } from "@/lib/vault-lock";

type Step = "form" | "waiting" | "late" | "done";
const MINIMUM = 500;
const CHECK_EVERY_MS = 8000;
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;

export default function VaultDepositScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [step, setStep] = useState<Step>("form");
  const [amountText, setAmountText] = useState("");
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";
  const me = phase.kind === "ready" ? phase.staff.email : "";
  const amount = parseShillings(amountText);

  // While the person approves the prompt on their phone, ask the payment service how it went.
  useEffect(() => {
    if (step !== "waiting" || !reference) return;
    let current = true;
    const check = () => {
      // Waiting for a payment is activity: the vault stays open while the prompt is answered.
      touchVault(me);
      checkMyDeposit({ reference })
        .then((answer) => {
          if (!current) return;
          if (answer.status === "completed") {
            success();
            setStep("done");
          } else if (answer.status === "failed") {
            setProblem("The mobile money payment was not completed, so nothing was added to your wallet.");
            setNotice(null);
            setStep("form");
          }
        })
        .catch(() => undefined);
    };
    const interval = setInterval(check, CHECK_EVERY_MS);
    const timeout = setTimeout(() => {
      if (current) setStep("late");
    }, GIVE_UP_AFTER_MS);
    return () => {
      current = false;
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [me, reference, step]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!vaultIsOpen(me)) router.replace("/vault");
    }, 5000);
    return () => clearInterval(timer);
  }, [me, router]);

  const leave = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/vault")), [router]);

  if (!ready) return <Redirect href="/" />;
  if (!vaultIsOpen(me) && step === "form") return <Redirect href="/vault" />;

  const send = async () => {
    if (busy) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (amount < MINIMUM) return setProblem(`Minimum deposit is ${ugx(MINIMUM)}.`);
    if (!phone.trim()) return setProblem("Enter the mobile money number to pay from.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await startMyDeposit({ amount, phone: phone.trim() });
      if (!answer.ok || !answer.reference) return setProblem(answer.message);
      setReference(answer.reference);
      setNotice(answer.message);
      setStep("waiting");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      if (error instanceof ApiError && error.status === 403) {
        closeVault();
        return router.replace("/vault");
      }
      setProblem(
        error instanceof BackendUnavailableError
          ? "Deposits are not available here."
          : "We could not tell whether the payment request was sent. If a prompt appears on your phone you can approve it; wait a moment before trying again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={() => touchVault(me)}>
        <Stack.Screen options={{ headerShown: true, title: "Deposit", headerBackTitle: "Vault" }} />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: (step === "form" ? 0 : insets.bottom) + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
        >
          {step === "form" ? (
            <View className="gap-item">
              <Text variant="caption">
                A mobile money prompt is sent to the number you enter. Approve it with your mobile money PIN and the money is
                added to your wallet.
              </Text>
              <View>
                <Text className="mb-stack font-body-medium">Mobile money number</Text>
                <Input
                  accessibilityLabel="Mobile money number"
                  placeholder="07XXXXXXXX"
                  keyboardType="phone-pad"
                  inputMode="tel"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  value={phone}
                  onChangeText={(text) => {
                    setPhone(text);
                    setProblem(null);
                  }}
                />
                <Text variant="caption" className="mt-inline">
                  MTN or Airtel Uganda
                </Text>
              </View>
              <View>
                <Text className="mb-stack font-body-medium">Amount</Text>
                <Input
                  accessibilityLabel="Amount"
                  placeholder={`From ${ugx(MINIMUM)}`}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
              </View>
            </View>
          ) : null}

          {step === "waiting" || step === "late" ? (
            <View className="gap-item">
              <Text accessibilityRole="header" variant="title">
                {step === "waiting" ? "Approve the payment on your phone" : "Still waiting for the payment"}
              </Text>
              <View className="rounded-card bg-card p-inset">
                {step === "waiting" ? (
                  <View className="mb-item flex-row items-center gap-item">
                    <ActivityIndicator color={colors.primary} />
                    <Text className="flex-1">Waiting for your mobile money PIN…</Text>
                  </View>
                ) : null}
                <Text>
                  {step === "waiting"
                    ? notice
                    : "We have not heard back yet. If you approved the prompt, the money is added to your wallet as soon as the payment is confirmed. Check your balance later, and do not pay again."}
                </Text>
                <Text variant="caption" className="mt-stack" style={{ fontVariant: ["tabular-nums"] }}>
                  {amount === null ? "" : `${ugx(amount)} from ${phone.trim()}. `}Reference {reference}
                </Text>
              </View>
              <Button variant="tinted" className="min-h-[48px]" onPress={leave}>
                Back to my vault
              </Button>
            </View>
          ) : null}

          {step === "done" ? (
            <View className="gap-item">
              <Text accessibilityRole="header" variant="title">
                Deposit received
              </Text>
              <View className="rounded-card bg-card p-inset">
                <Text
                  accessibilityLabel={amount === null ? "Deposit received" : `${ugx(amount)} added to your wallet`}
                  className="font-display text-foreground"
                  style={{ fontSize: 32, lineHeight: 40 }}
                >
                  {amount === null ? "" : ugx(amount)}
                </Text>
                <Text className="mt-inline">has been added to your wallet.</Text>
                <Text variant="caption" className="mt-stack">
                  Reference {reference}
                </Text>
              </View>
              <Button className="min-h-[48px]" onPress={leave}>
                Back to my vault
              </Button>
            </View>
          ) : null}
        </ScrollView>
        {step === "form" ? (
          <PinnedBar
            label={amount === null ? "Send payment request" : `Deposit ${ugx(amount)}`}
            busy={busy}
            disabled={amount === null}
            problem={problem}
            onPress={() => void send()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
