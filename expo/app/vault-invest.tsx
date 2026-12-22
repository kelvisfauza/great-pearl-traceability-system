import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { createMyInvestment, getMyInvestments, withdrawMyInvestmentEarly, type GetMyInvestmentsOutput } from "@/lib/api.gen";
import { dayLabel, ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { space } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetMyInvestmentsOutput;
type Investment = Desk["investments"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

export default function VaultInvestScreen() {
  const { ready, open, touch, failure } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [amountText, setAmountText] = useState("");
  const [busy, setBusy] = useState(false);
  // The investment whose early-withdrawal figures are open for a yes or no.
  const [leaving, setLeaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getMyInvestments() });
    } catch (error) {
      const message = failure(error, "load your investments");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const growing = desk?.investments.filter((entry) => entry.active).length ?? 0;
  const tooSmall = desk !== null && amount !== null && amount < desk.minimum;
  const tooMuch = desk !== null && amount !== null && amount > desk.available;
  const canInvest = desk !== null && amount !== null && !tooSmall && !tooMuch;

  const act = async (what: string, call: () => Promise<{ ok: boolean; message: string }>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await call();
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      done();
      await load();
    } catch (error) {
      const message = failure(error, what);
      setProblem(message && `${message} Close and reopen this screen to see where it stands before trying again.`);
    } finally {
      setBusy(false);
    }
  };

  const invest = () => {
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    void act(
      "tell whether your investment was saved",
      () => createMyInvestment({ amount }),
      () => setAmountText(""),
    );
  };

  const takeOut = (id: string) =>
    void act(
      "tell whether your money was returned",
      () => withdrawMyInvestmentEarly({ investmentId: id }),
      () => setLeaving(null),
    );

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your investments" className="gap-stack">
          <View className="min-h-[120px] rounded-card bg-muted" />
          <View className="min-h-[96px] rounded-card bg-muted" />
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

      {desk ? (
        <>
          <Text variant="caption">Invested and growing</Text>
          <Text accessibilityLabel={`Invested and growing ${ugx(desk.totalInvested)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44 }}>
            {ugx(desk.totalInvested)}
          </Text>
          <Text variant="caption" className="mt-inline">
            {growing > 0 ? `Pays ${ugx(desk.expectedReturn)} into your wallet if left to mature.` : "Nothing is invested at the moment."}
          </Text>

          {notice ? (
            <View accessibilityRole="alert" className="mt-item rounded-card bg-primary/10 p-inset">
              <Text>{notice}</Text>
            </View>
          ) : null}
          {problem ? (
            <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
              <Text className="text-destructive">{problem}</Text>
            </View>
          ) : null}

          <View className="mt-group rounded-card bg-card p-inset">
            <Text accessibilityRole="header" className="font-body-semibold text-lg">
              Invest from your wallet
            </Text>
            <Text variant="caption" className="mt-inline">
              Earn {desk.rate}% in {desk.months} months. Minimum {ugx(desk.minimum)}. You can invest up to {ugx(desk.available)} now.
            </Text>
            <Input
              className="mt-item"
              accessibilityLabel="Amount to invest"
              placeholder={`From ${ugx(desk.minimum)}`}
              keyboardType="number-pad"
              inputMode="numeric"
              value={amountText}
              onChangeText={(text) => {
                setAmountText(text);
                setProblem(null);
              }}
            />
            {tooSmall ? (
              <Text variant="caption" className="mt-inline">
                Minimum investment is {ugx(desk.minimum)}.
              </Text>
            ) : null}
            {tooMuch && !tooSmall ? (
              <Text variant="caption" className="mt-inline">
                Your wallet has {ugx(desk.available)} to invest.
              </Text>
            ) : null}
            {canInvest && amount !== null ? (
              <View className="mt-item">
                <Row label="You invest" value={ugx(amount)} first />
                <Row label={`Interest (${desk.rate}%)`} value={`+ ${ugx(Math.round((amount * desk.rate) / 100))}`} />
                <Row label={`Paid to your wallet in ${desk.months} months`} value={ugx(amount + Math.round((amount * desk.rate) / 100))} strong />
              </View>
            ) : null}
            <Button className="mt-item min-h-[48px]" disabled={busy || !canInvest} onPress={invest}>
              {busy && leaving === null ? "Investing…" : amount === null ? "Invest" : `Invest ${ugx(amount)}`}
            </Button>
            <Text variant="caption" className="mt-item">
              The money leaves your wallet now and comes back with interest when it matures. You can take it out early: you get the interest for the days it stayed, less {Math.round(desk.earlyPenalty * 100)}% of
              that interest. The amount you invested is never reduced.
            </Text>
          </View>

          <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
            Your investments
          </Text>
        </>
      ) : null}
    </View>
  );

  const card = (item: Investment) => {
    const exit = item.earlyExit;
    return (
      <View className="mb-stack rounded-card bg-card p-inset">
        <View className="flex-row items-center gap-item">
          <Text className="flex-1 font-body-semibold text-lg" style={{ fontVariant: ["tabular-nums"] }}>
            {ugx(item.amount)}
          </Text>
          <View className={`rounded-full px-3 py-1 ${item.active ? "bg-primary/10" : "bg-muted"}`}>
            <Text variant="caption" className={item.active ? "text-primary" : ""}>
              {item.stateLabel}
            </Text>
          </View>
        </View>

        {item.active && exit ? (
          <>
            <View accessibilityLabel={`${Math.round(item.progress * 100)}% of the way to maturity`} className="mt-item h-2 overflow-hidden rounded-full bg-muted">
              <View className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(2, Math.round(item.progress * 100))}%` }} />
            </View>
            <Text variant="caption" className="mt-stack">
              Started {dayLabel(item.startedOn)} · matures {dayLabel(item.maturesOn)} · {item.daysLeft === 1 ? "1 day left" : `${item.daysLeft} days left`}
            </Text>
            <View className="mt-stack">
              <Row label={`At maturity (${item.rate}%)`} value={ugx(item.payoutAtMaturity)} first />
              <Row label="If taken out today" value={ugx(exit.payout)} />
            </View>

            {leaving === item.id ? (
              <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
                <Text className="font-body-semibold">Take this money out early?</Text>
                <Text className="mt-inline">
                  {ugx(exit.payout)} goes back to your wallet now: your {ugx(item.amount)}
                  {exit.interest > 0 ? ` plus ${ugx(exit.interest - exit.penalty)} interest for ${exit.days} days (after an early charge of ${ugx(exit.penalty)})` : " with no interest yet"}. You give up{" "}
                  {ugx(item.payoutAtMaturity - exit.payout)} that waiting until {dayLabel(item.maturesOn)} would pay. This cannot be undone.
                </Text>
                <Button className="mt-item min-h-[48px]" disabled={busy} onPress={() => takeOut(item.id)}>
                  {busy ? "Returning your money…" : `Yes, return ${ugx(exit.payout)}`}
                </Button>
                <Button variant="ghost" className="mt-stack min-h-[48px]" disabled={busy} onPress={() => setLeaving(null)}>
                  Keep it growing
                </Button>
              </View>
            ) : (
              <Button
                variant="ghost"
                className="mt-stack min-h-[48px]"
                disabled={busy}
                onPress={() => {
                  setProblem(null);
                  setNotice(null);
                  setLeaving(item.id);
                }}
              >
                Withdraw early
              </Button>
            )}
          </>
        ) : (
          <Text variant="caption" className="mt-stack">
            Started {dayLabel(item.startedOn)}
            {item.paid ? ` · paid ${ugx(item.paid.amount)}${item.paid.interest > 0 ? ` (interest ${ugx(item.paid.interest)})` : ""}${item.paid.at ? ` on ${ugandaTime(item.paid.at)}` : ""}` : ""}
          </Text>
        )}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={touch}>
        <Stack.Screen options={{ headerShown: true, title: "Invest & Earn", headerBackTitle: "Vault" }} />
        <FlatList
          data={desk?.investments ?? []}
          keyExtractor={(entry) => entry.id}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          ListHeaderComponent={header}
          ListEmptyComponent={desk ? <Text variant="caption">Your investments will appear here once you make the first one.</Text> : undefined}
          renderItem={({ item }) => card(item)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Row({ label, value, first = false, strong = false }: { label: string; value: string; first?: boolean; strong?: boolean }) {
  return (
    <View className={`min-h-[44px] flex-row items-center gap-item py-stack ${first ? "" : "border-t-hairline border-border"}`}>
      <Text className="flex-1">{label}</Text>
      <Text className={strong ? "font-body-semibold" : "font-body-medium"} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}
