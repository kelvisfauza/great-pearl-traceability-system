import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { fundTreasuryAccount, getTreasury, moveTreasuryFunds, type GetTreasuryOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Channel = "yo_payments" | "gosente" | "cash" | "bank";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetTreasuryOutput };
const CHANNELS: { value: Channel; label: string }[] = [
  { value: "yo_payments", label: "Yo Payments float" },
  { value: "gosente", label: "GosentePay" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
];

export default function TreasuryActScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const moving = kind === "move";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [account, setAccount] = useState("");
  const [to, setTo] = useState("");
  const [channel, setChannel] = useState<Channel>("yo_payments");
  const [amountText, setAmountText] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", desk: await getTreasury() });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load the accounts", "the Treasury") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const accounts = desk?.accounts.filter((a) => a.fundable) ?? [];
  const name = (code: string) => accounts.find((a) => a.code === code)?.name ?? "";
  const options = (skip?: string) => accounts.filter((a) => a.code !== skip).map((a) => ({ value: a.code, label: `${a.name} (${ugx(a.balance)})` }));

  const check = (): string | null => {
    if (!account) return moving ? "Choose the account the money leaves." : "Choose the account to fund.";
    if (moving && !to) return "Choose the account the money goes to.";
    if (amount === null || amount <= 0) return "Enter the amount in whole shillings.";
    const from = accounts.find((a) => a.code === account);
    if (moving && from && amount > from.balance) return `${from.name} holds only ${ugx(from.balance)}.`;
    return null;
  };

  const press = async () => {
    if (busy) return;
    const found = check();
    if (found) return setProblem(found);
    setProblem(null);
    if (!confirming) return setConfirming(true);
    if (amount === null) return;
    setBusy(true);
    try {
      const answer = moving
        ? await moveTreasuryFunds(note.trim() ? { from: account, to, amount, note: note.trim() } : { from: account, to, amount })
        : await fundTreasuryAccount(note.trim() ? { account, amount, channel, note: note.trim() } : { account, amount, channel });
      if (!answer.ok) {
        setConfirming(false);
        return setProblem(answer.message);
      }
      success();
      setDone(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setConfirming(false);
      setProblem(`${failureWords(error, moving ? "move the money" : "fund the account", "this")} Check the account's movements before trying again.`);
    } finally {
      setBusy(false);
    }
  };

  const title = moving ? "Move money" : "Fund account";
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title, headerBackTitle: "Treasury" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {state.kind === "loading" ? <View accessibilityLabel="Loading accounts" className="min-h-[200px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}
          {desk && !desk.canAct ? (
            <View className="rounded-card bg-card p-inset">
              <Text>Only the Super Admin can fund accounts or move money between them.</Text>
            </View>
          ) : null}
          {desk?.canAct && done ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done}</Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Back to the Treasury
              </Button>
            </View>
          ) : null}
          {desk?.canAct && !done && !confirming ? (
            <View className="gap-item">
              <Text variant="caption">
                {moving
                  ? "Moves money between two treasury accounts. Nothing leaves the company."
                  : "Records real money brought in from Yo Payments, GosentePay, cash or the bank and places it in an account."}
              </Text>
              <Choice label={moving ? "From" : "Account"} wrap value={account} onChange={(value) => { setAccount(value); if (value === to) setTo(""); }} options={options()} />
              {moving ? <Choice label="To" wrap value={to} onChange={setTo} options={options(account)} /> : <Choice label="Money comes from" wrap value={channel} onChange={setChannel} options={CHANNELS} />}
              <View>
                <Text variant="caption">Amount (UGX)</Text>
                <Input accessibilityLabel="Amount in shillings" className="mt-inline" keyboardType="number-pad" placeholder="e.g. 2,000,000" value={amountText} onChangeText={setAmountText} />
              </View>
              <View>
                <Text variant="caption">Note (optional)</Text>
                <Input accessibilityLabel="Note" className="mt-inline" placeholder={moving ? "e.g. Bonuses from Profits" : "e.g. December salaries budget"} value={note} onChangeText={setNote} />
              </View>
            </View>
          ) : null}
          {desk?.canAct && !done && confirming && amount !== null ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">Check before you confirm</Text>
              <Text className="mt-inline font-display text-foreground" style={{ fontSize: 32, lineHeight: 40 }}>
                {ugx(amount)}
              </Text>
              <Text className="mt-inline">
                {moving ? `From ${name(account)} to ${name(to)}` : `Into ${name(account)}, from ${CHANNELS.find((c) => c.value === channel)?.label ?? channel}`}
              </Text>
              {note.trim() ? <Text variant="caption">{note.trim()}</Text> : null}
              <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => setConfirming(false)}>
                Change
              </Button>
            </View>
          ) : null}
        </ScrollView>
        {desk?.canAct && !done ? (
          <PinnedBar label={confirming ? (moving ? "Confirm and move" : "Confirm and fund") : "Review"} busy={busy} problem={problem} onPress={() => void press()} />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
