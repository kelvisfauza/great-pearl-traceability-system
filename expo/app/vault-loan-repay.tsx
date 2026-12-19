import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getLoanRepayment, repayMyLoan, type GetLoanRepaymentOutput } from "@/lib/api.gen";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { space } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetLoanRepaymentOutput;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

// One reference per filled-in form, so a payment repeated by a retry is recognised instead of taken twice.
const newReference = (loanId: string) => `LOANREPAY-WALLET-${loanId.slice(0, 8).toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0")}`;

export default function VaultLoanRepayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loanId = typeof id === "string" ? id : "";
  const { ready, open, touch, failure, router } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [amountText, setAmountText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const reference = useRef(newReference(loanId));
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getLoanRepayment({ loanId }) });
    } catch (error) {
      const message = failure(error, "load what is owed on this loan");
      if (message) setState({ kind: "error", message });
    }
  }, [failure, loanId]);

  useEffect(() => {
    if (ready && loanId) void load();
  }, [load, loanId, ready]);

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;
  if (!loanId) return <Redirect href="/vault-loans" />;

  const desk = state.kind === "ready" && state.desk.ok ? state.desk : null;
  const most = desk ? Math.min(desk.payoff, desk.walletAvailable) : 0;
  const closes = desk !== null && amount !== null && amount === desk.payoff;

  const pay = async () => {
    if (busy || !desk) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (amount > desk.payoff) return setProblem(`The most that can be paid on this loan now is ${ugx(desk.payoff)}.`);
    if (amount > desk.walletAvailable) return setProblem(`Your wallet has ${ugx(desk.walletAvailable)} available for this payment.`);
    if (amount < desk.minimum && amount < desk.payoff) return setProblem(`The least you can pay is ${ugx(desk.minimum)}.`);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await repayMyLoan({ loanId, amount, reference: reference.current, seenPayoff: desk.payoff });
      if (!answer.ok) {
        setProblem(answer.message);
        // Nothing was taken; show the figures as they stand now.
        if (answer.payoff !== null) await load();
        return;
      }
      success();
      setDone(answer.message);
    } catch (error) {
      // The same reference is kept, so trying again cannot take the money twice.
      const message = failure(error, "tell whether your payment went through");
      setProblem(message && `${message} Trying again is safe: the same payment is never taken twice.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={touch}>
        <Stack.Screen options={{ headerShown: true, title: "Repay loan", headerBackTitle: "Loans" }} />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: (desk && !done ? 0 : insets.bottom) + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
        >
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading what is owed on this loan" className="gap-stack">
              <View className="min-h-[96px] rounded-card bg-muted" />
              <View className="min-h-[52px] rounded-card bg-muted" />
            </View>
          ) : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button
                className="mt-item"
                onPress={() => {
                  setState({ kind: "loading" });
                  void load();
                }}
              >
                Try again
              </Button>
            </View>
          ) : null}
          {state.kind === "ready" && !state.desk.ok ? (
            <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
              <Text>{state.desk.message}</Text>
              <Button className="mt-item" onPress={() => router.back()}>
                Back to loans
              </Button>
            </View>
          ) : null}

          {done ? (
            <View className="gap-item">
              <View accessibilityRole="alert" className="rounded-card bg-primary/10 p-inset">
                <Text className="font-body-semibold">Payment received</Text>
                <Text className="mt-inline">{done}</Text>
                <Text variant="caption" className="mt-stack">
                  Reference {reference.current}
                </Text>
              </View>
              <Button onPress={() => router.back()}>Back to loans</Button>
            </View>
          ) : null}

          {desk && !done ? (
            <View className="gap-item">
              <View>
                <Text variant="caption">To close this loan today</Text>
                <Text accessibilityLabel={`To close this loan today ${ugx(desk.payoff)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44 }}>
                  {ugx(desk.payoff)}
                </Text>
                <Text variant="caption" className="mt-inline">
                  {desk.payoff < desk.remaining
                    ? `Your schedule shows ${ugx(desk.remaining)}. Paying early costs less because interest is charged only for the days you held the money.`
                    : "This is what your schedule still shows as owed."}
                </Text>
              </View>
              <View className="rounded-card bg-card p-inset">
                <Text>In your wallet for this payment: {ugx(desk.walletAvailable)}</Text>
                <Text variant="caption" className="mt-inline">
                  Only your own wallet money is used. Money waiting on a withdrawal request, locked money and overdraft are left out.
                </Text>
              </View>
              <View>
                <Text className="mb-stack font-body-medium">Amount to pay</Text>
                <Input
                  accessibilityLabel="Amount to pay"
                  placeholder={most > 0 ? `Up to ${ugx(most)}` : "Nothing in your wallet to pay with"}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
                {desk.walletAvailable >= desk.payoff ? (
                  <Button
                    variant="tinted"
                    className="mt-stack min-h-[44px]"
                    onPress={() => {
                      setAmountText(String(desk.payoff));
                      setProblem(null);
                    }}
                  >
                    Pay it off in full
                  </Button>
                ) : null}
                <Text variant="caption" className="mt-stack">
                  {closes ? "This payment closes the loan." : "A part payment goes to your earliest unpaid installments first. The loan closes only when the full amount above is paid."}
                </Text>
              </View>
            </View>
          ) : null}
        </ScrollView>
        {desk && !done ? (
          <PinnedBar
            label={amount === null ? "Pay from wallet" : closes ? `Pay ${ugx(amount)} and close the loan` : `Pay ${ugx(amount)} from wallet`}
            busy={busy}
            disabled={amount === null || most <= 0}
            problem={problem}
            onPress={() => void pay()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
