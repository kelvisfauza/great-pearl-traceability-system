import { Redirect, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { collectLoanByPhone, getLoanTrackerLoan, requestLoanWalletRepayment, waiveLoanPenalty, type GetLoanTrackerLoanOutput } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { loanTypeName } from "@/lib/loan-names";
import { parseShillings } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Loan = GetLoanTrackerLoanOutput;
type Action = "wallet" | "phone" | "waive";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; loan: Loan };

/** One loan in the tracker: its figures and installments, and the three things an administrator can do about it. */
export default function LoanTrackerLoanScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [action, setAction] = useState<Action | null>(null);
  const [amountText, setAmountText] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return;
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", loan: await getLoanTrackerLoan({ id }) });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "open this loan", "Loan Tracker") });
      }
    },
    [id, recheckSession],
  );
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(loaded.current);
    }, [load, ready]),
  );
  // The borrower approving or declining shows here at once.
  useDoorbell("loan_repayment_requests_changed", () => {
    if (ready) void load(true);
  });

  if (!ready || !id) return <Redirect href="/" />;
  const loan = state.kind === "ready" ? state.loan : null;
  const amount = parseShillings(amountText);

  const start = (next: Action) => {
    setAction(action === next ? null : next);
    setAmountText("");
    setReason("");
    setPhone("");
    setProblem(null);
  };

  const submit = async () => {
    if (!loan || !action || busy) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (action === "waive") {
      if (amount > loan.waivable) return setProblem(`The most that can be waived on this loan is ${ugx(loan.waivable)}.`);
      if (reason.trim().length < 5) return setProblem("Write the reason for waiving this penalty.");
    } else if (amount > loan.payoff) return setProblem(`The most that can be paid on this loan now is ${ugx(loan.payoff)}.`);
    setBusy(true);
    setProblem(null);
    try {
      const result =
        action === "wallet"
          ? await requestLoanWalletRepayment({ loanId: loan.id, amount })
          : action === "phone"
            ? await collectLoanByPhone({ loanId: loan.id, amount, ...(phone.trim() ? { phone: phone.trim() } : {}) })
            : await waiveLoanPenalty({ loanId: loan.id, amount, reason: reason.trim() });
      if (!result.ok) return setProblem(result.message);
      setAction(null);
      toast.show({ message: result.message, symbol: "checkmark.circle", duration: 6000 });
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      // A payment prompt whose answer was lost may still have reached the phone: say so instead of inviting a second one.
      setProblem(action === "phone" ? "We could not tell whether the payment request was sent. Wait a few minutes before sending another." : "That was not saved. Check your connection and try again.");
      void load(true);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading this loan" className="gap-stack">
          <View className="min-h-[140px] rounded-card bg-muted" />
          <View className="min-h-[120px] rounded-card bg-muted" />
        </View>
      ) : state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : loan ? (
        <>
          <Text accessibilityRole="header" variant="subtitle">
            {loan.borrower}
          </Text>
          <Text variant="caption">
            {loanTypeName(loan.type)} of {ugx(loan.loanAmount)}
            {loan.startDate ? `, from ${dayLabel(loan.startDate)}` : ""}
          </Text>
          <Text variant="caption" className="mt-item">
            Still owed
          </Text>
          <Text className="font-display text-foreground" style={{ fontSize: 34, lineHeight: 42 }}>
            {ugx(loan.owed)}
          </Text>
          <View className="mt-item rounded-card bg-card px-inset">
            <Line label="Paid so far" value={ugx(loan.paid)} />
            <Line label="Closes the loan today" value={ugx(loan.payoff)} />
            <Line label="Penalties still owed" value={ugx(loan.waivable)} warn={loan.waivable > 0} />
            <Line label="In their wallet for a repayment" value={ugx(loan.walletAvailable)} last />
          </View>

          {loan.request ? (
            <View accessibilityRole="alert" className="mt-item rounded-card bg-primary/15 p-inset">
              <Text className="font-body-semibold">Waiting for their approval</Text>
              <Text variant="caption" className="mt-inline text-foreground">
                {loan.request.by} asked for {ugx(loan.request.amount)} from their wallet on {ugandaDateTime(loan.request.at)}. Nothing is taken unless they approve; the request lapses on {ugandaDateTime(loan.request.expiresAt)}.
              </Text>
            </View>
          ) : null}
          {loan.collecting ? (
            <View accessibilityRole="alert" className="mt-item rounded-card bg-primary/15 p-inset">
              <Text className="font-body-semibold">Payment request on their phone</Text>
              <Text variant="caption" className="mt-inline text-foreground">
                {ugx(loan.collecting.amount)} was asked from {loan.collecting.phone} on {ugandaDateTime(loan.collecting.at)}. The loan is updated when they enter their PIN.
              </Text>
            </View>
          ) : null}

          {loan.ownLoan ? (
            <Text variant="caption" className="mt-group">
              This is your own loan, so another administrator has to act on it. You can repay it from your vault.
            </Text>
          ) : loan.payoff > 0 ? (
            <View className="mt-group gap-stack">
              <Button variant={action === "wallet" ? "default" : "tinted"} disabled={!!loan.request} onPress={() => start("wallet")}>
                Ask to repay from their wallet
              </Button>
              <Button variant={action === "phone" ? "default" : "tinted"} disabled={!!loan.collecting} onPress={() => start("phone")}>
                Collect from their phone
              </Button>
              {loan.canWaive && loan.waivable > 0 ? (
                <Button variant={action === "waive" ? "default" : "tinted"} onPress={() => start("waive")}>
                  Waive a penalty
                </Button>
              ) : null}
            </View>
          ) : null}

          {action && loan ? (
            <View className="mt-item rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{action === "wallet" ? "Ask to repay from their wallet" : action === "phone" ? "Collect from their phone" : "Waive a penalty"}</Text>
              <Text variant="caption" className="mt-inline">
                {action === "wallet"
                  ? `${loan.borrower} gets a notification and approves or declines in the app. Nothing leaves their wallet unless they approve.`
                  : action === "phone"
                    ? `${loan.borrower} gets a mobile money prompt and pays by entering their own PIN.`
                    : "The penalty comes off what is owed. The reason is kept with your name."}
              </Text>
              <Text className="mb-stack mt-item font-body-medium">Amount</Text>
              <Input
                accessibilityLabel="Amount"
                placeholder={`Up to ${ugx(action === "waive" ? loan.waivable : loan.payoff)}`}
                keyboardType="number-pad"
                inputMode="numeric"
                value={amountText}
                onChangeText={(text) => {
                  setAmountText(text);
                  setProblem(null);
                }}
              />
              {action === "phone" ? (
                <>
                  <Text className="mb-stack mt-item font-body-medium">Mobile money number</Text>
                  <Input
                    accessibilityLabel="Mobile money number"
                    placeholder={loan.phone ? `${loan.phone} (saved)` : "0772 123456"}
                    keyboardType="phone-pad"
                    inputMode="tel"
                    value={phone}
                    onChangeText={(text) => {
                      setPhone(text);
                      setProblem(null);
                    }}
                  />
                  <Text variant="caption" className="mt-stack">
                    {loan.phone ? "Leave this empty to use their saved number." : "No number is saved for this person."}
                  </Text>
                </>
              ) : null}
              {action === "waive" ? (
                <>
                  <Text className="mb-stack mt-item font-body-medium">Reason</Text>
                  <Input
                    accessibilityLabel="Reason for waiving"
                    placeholder="Why this penalty is being waived"
                    value={reason}
                    onChangeText={(text) => {
                      setReason(text);
                      setProblem(null);
                    }}
                    multiline
                    rows={2}
                    maxLength={300}
                  />
                </>
              ) : null}
              {problem ? (
                <Text accessibilityRole="alert" className="mt-item text-destructive">
                  {problem}
                </Text>
              ) : null}
              <View className="mt-item flex-row gap-item">
                <Button variant="tinted" className="flex-1" disabled={busy} onPress={() => setAction(null)}>
                  Cancel
                </Button>
                <Button className="flex-1" disabled={busy || amount === null} onPress={() => void submit()}>
                  {busy ? "Sending" : action === "wallet" ? "Send for approval" : action === "phone" ? "Send payment request" : "Waive penalty"}
                </Button>
              </View>
            </View>
          ) : null}

          <Text variant="caption" className="mb-stack mt-group font-body-semibold">
            Installments
          </Text>
        </>
      ) : null}
    </View>
  );

  const footer =
    loan && loan.waivers.length > 0 ? (
      <View className="mt-group">
        <Text variant="caption" className="mb-stack font-body-semibold">
          Penalties waived
        </Text>
        <View className="rounded-card bg-card px-inset">
          {loan.waivers.map((waiver, index) => (
            <View key={`${waiver.at}-${index}`} className={`py-item ${index === loan.waivers.length - 1 ? "" : "border-b-hairline border-border"}`}>
              <Text className="font-body-medium">
                {ugx(waiver.amount)} by {waiver.by}
              </Text>
              <Text variant="caption" className="mt-inline">
                {ugandaDateTime(waiver.at)}. {waiver.reason}
              </Text>
            </View>
          ))}
        </View>
      </View>
    ) : undefined;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Loan", headerBackTitle: "Loans" }} />
        <FlatList
          data={loan?.installments ?? []}
          keyExtractor={(row) => String(row.number)}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={
            loan ? (
              <Text variant="caption" className="py-item">
                No installments are scheduled on this loan.
              </Text>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
          renderItem={({ item }) => {
            const left = Math.max(0, item.amount - item.paid);
            const state = item.status === "paid" ? "Paid" : item.status === "waived" ? "Waived" : item.overdue ? "Late" : item.paid > 0 ? "Part paid" : "To pay";
            return (
              <Pressable accessible accessibilityLabel={`Installment ${item.number}, ${ugx(item.amount)}, due ${dayLabel(item.dueDate)}, ${state}`} className="min-h-[56px] flex-row items-center gap-item border-b-hairline border-border py-stack">
                <View className="flex-1">
                  <Text className="font-body-medium">
                    {item.number}. {dayLabel(item.dueDate)}
                  </Text>
                  <Text variant="caption" className={item.overdue ? "text-destructive" : ""}>
                    {state}
                    {item.status !== "paid" && item.paid > 0 ? `, ${ugx(left)} left` : ""}
                    {item.penalty > 0 ? `, penalty ${ugx(item.penalty)}` : ""}
                  </Text>
                </View>
                <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                  {ugx(item.amount)}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Line({ label, value, warn = false, last = false }: { label: string; value: string; warn?: boolean; last?: boolean }) {
  return (
    <View className={`min-h-[48px] flex-row items-center gap-item ${last ? "" : "border-b-hairline border-border"}`}>
      <Text className="flex-1">{label}</Text>
      <Text className={warn ? "font-body-semibold text-destructive" : "font-body-semibold"} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}
