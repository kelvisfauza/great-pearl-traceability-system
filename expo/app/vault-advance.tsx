import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getMySalaryAdvance, repayMySalaryAdvance, requestMySalaryAdvance, type GetMySalaryAdvanceOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { space } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetMySalaryAdvanceOutput;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

export default function VaultAdvanceScreen() {
  const { ready, open, touch, failure } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getMySalaryAdvance() });
    } catch (error) {
      const message = failure(error, "load your salary advance");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const mode = !desk ? null : desk.active ? "repay" : desk.pending ? "waiting" : "request";
  const fee = amount === null || !desk ? 0 : Math.round(amount * desk.feeRate);

  const submit = async () => {
    if (busy || !desk) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (mode === "request" && !reason.trim()) return setProblem("Briefly say why you need the advance.");
    setBusy(true);
    setProblem(null);
    try {
      const answer =
        mode === "repay" && desk.active ? await repayMySalaryAdvance({ advanceId: desk.active.id, amount }) : await requestMySalaryAdvance({ amount, reason: reason.trim() });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      setAmountText("");
      setReason("");
      await load();
    } catch (error) {
      const message = failure(error, mode === "repay" ? "tell whether your payment went through" : "tell whether your request was saved");
      setProblem(message && `${message} Close and reopen this screen to see where it stands before trying again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={touch}>
        <Stack.Screen options={{ headerShown: true, title: "Salary advance", headerBackTitle: "Vault" }} />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: (mode === "waiting" || !mode ? insets.bottom : 0) + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
        >
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading your salary advance" className="gap-stack">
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

          {notice ? (
            <View accessibilityRole="alert" className="mb-item rounded-card bg-primary/10 p-inset">
              <Text>{notice}</Text>
            </View>
          ) : null}

          {desk?.active ? (
            <View className="gap-item">
              <View>
                <Text variant="caption">You owe on your advance</Text>
                <Text accessibilityLabel={`You owe ${ugx(desk.active.owed)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44 }}>
                  {ugx(desk.active.owed)}
                </Text>
                <Text variant="caption" className="mt-inline">
                  Advance of {ugx(desk.active.original)}, received {ugandaTime(desk.active.since)}. What is left is recovered from your salary on the 27th.
                </Text>
              </View>
              <View>
                <Text className="mb-stack font-body-medium">Pay from your wallet</Text>
                <Input
                  accessibilityLabel="Amount to pay"
                  placeholder={desk.payable > 0 ? `Up to ${ugx(desk.payable)}` : "Nothing in your wallet to pay with"}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
                <Text variant="caption" className="mt-inline">
                  Paid from the money in your wallet only. Paying with overdraft is done on the website. Only one advance is allowed at a time.
                </Text>
              </View>
            </View>
          ) : null}

          {desk && mode === "waiting" && desk.pending ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">Waiting for approval</Text>
              <Text className="mt-inline">
                Your request for {ugx(desk.pending.amount)}, sent {ugandaTime(desk.pending.requestedAt)}, is waiting for an administrator. You can ask for another only after it is decided.
              </Text>
            </View>
          ) : null}

          {desk && mode === "request" ? (
            <View className="gap-item">
              <View>
                <Text className="mb-stack font-body-medium">Amount</Text>
                <Input
                  accessibilityLabel="Amount"
                  placeholder={`Up to ${ugx(desk.maximum)}`}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
              </View>
              <View>
                <Text className="mb-stack font-body-medium">Reason</Text>
                <Input
                  accessibilityLabel="Reason"
                  placeholder="Briefly say why you need it"
                  value={reason}
                  maxLength={300}
                  onChangeText={(text) => {
                    setReason(text);
                    setProblem(null);
                  }}
                />
              </View>
              {amount !== null && amount <= desk.maximum ? (
                <View className="rounded-card bg-card p-inset">
                  <Text>
                    Access fee ({Math.round(desk.feeRate * 100)}%): {ugx(fee)}, taken from your wallet when the advance is approved.
                  </Text>
                  <Text className="mt-inline">Recovered from your salary: {ugx(amount)}.</Text>
                </View>
              ) : null}
              <Text variant="caption">One administrator approves it. On approval the money is paid into your wallet, and the full advance is recovered from your next salary.</Text>
            </View>
          ) : null}
        </ScrollView>
        {desk && (mode === "request" || mode === "repay") ? (
          <PinnedBar
            label={mode === "repay" ? (amount === null ? "Pay from wallet" : `Pay ${ugx(amount)} from wallet`) : amount === null ? "Request advance" : `Request ${ugx(amount)}`}
            busy={busy}
            disabled={amount === null || (mode === "repay" && desk.payable <= 0)}
            problem={problem}
            onPress={() => void submit()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
