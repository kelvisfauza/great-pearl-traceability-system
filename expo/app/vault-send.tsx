import { Redirect, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getMySendDesk, listSendRecipients, sendMyMoney, type GetMySendDeskOutput, type ListSendRecipientsOutput } from "@/lib/api.gen";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetMySendDeskOutput;
type Quote = NonNullable<Desk["quote"]>;
type Person = ListSendRecipientsOutput["recipients"][number];
type Step = "who" | "amount" | "done";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk; people: Person[] };

const plain = (text: string) => text.toLowerCase().replace(/[\s-]/g, "");
// One reference per filled-in form, so a send repeated by a retry is recognised instead of sent twice.
const newReference = () => `SEND-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0")}`;

export default function VaultSendScreen() {
  const { ready, me, open, touch, failure, router } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [step, setStep] = useState<Step>("who");
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<Person | null>(null);
  const [amountText, setAmountText] = useState("");
  const [quote, setQuote] = useState<{ amount: number; quote: Quote } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const reference = useRef(newReference());
  const asked = useRef(0);
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const [desk, list] = await Promise.all([getMySendDesk({}), listSendRecipients()]);
      setState({ kind: "ready", desk, people: list.recipients });
    } catch (error) {
      const message = failure(error, "load who you can send money to");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  // How the amount typed would be paid for, asked a moment after typing stops.
  useEffect(() => {
    if (!ready || step !== "amount" || amount === null) return;
    const mine = ++asked.current;
    const timer = setTimeout(() => {
      getMySendDesk({ amount })
        .then((desk) => {
          if (mine === asked.current && desk.quote) setQuote({ amount, quote: desk.quote });
        })
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [amount, ready, step]);

  const desk = state.kind === "ready" ? state.desk : null;
  const people = state.kind === "ready" ? state.people : [];
  const found = useMemo(() => {
    const wanted = plain(search);
    return wanted ? people.filter((entry) => plain(entry.name).includes(wanted) || plain(entry.account).includes(wanted)) : people;
  }, [people, search]);

  if (!ready) return <Redirect href="/" />;
  if (!open && step !== "done") return <Redirect href="/vault" />;

  const shown = quote && quote.amount === amount ? quote.quote : null;
  const usesOverdraft = (shown?.fromOverdraft ?? 0) > 0;

  const send = async () => {
    if (busy || !person) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await sendMyMoney({ recipientId: person.id, amount, reference: reference.current, useOverdraft: agreed });
      if (answer.quote) setQuote({ amount, quote: answer.quote });
      if (!answer.ok) return setProblem(answer.needsOverdraft ? "Tick the box to agree to use your overdraft for this transfer." : answer.message);
      success();
      setDone(answer.message);
      setStep("done");
    } catch (error) {
      const message = failure(error, "tell whether the money was sent");
      // The same reference is kept, so trying again cannot send it twice.
      setProblem(message && `${message} If you try again, it will not be sent twice.`);
    } finally {
      setBusy(false);
    }
  };

  const padding = {
    paddingTop: space.margin,
    paddingBottom: (step === "amount" ? 0 : insets.bottom) + space.group,
    paddingLeft: insets.left + space.margin,
    paddingRight: insets.right + space.margin,
  };

  const top = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading who you can send money to" className="gap-stack">
          <View className="min-h-[52px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load()}>
            Try again
          </Button>
        </View>
      ) : null}
      {desk?.closed ? (
        <View accessibilityRole="alert" className="rounded-card bg-destructive/10 p-inset">
          <Text className="font-body-semibold text-destructive">You cannot send money now</Text>
          <Text className="mt-inline text-destructive">{desk.closed}</Text>
        </View>
      ) : null}
      {desk && !desk.closed ? (
        <>
          <Text accessibilityRole="header" variant="subtitle">
            Who are you sending to?
          </Text>
          <Text variant="caption" className="mb-item mt-inline">
            Money moves straight into a fellow employee's wallet. To pay a phone number instead, use a withdrawal.
          </Text>
          <Input accessibilityLabel="Search by name or wallet account number" placeholder="Search name or wallet account number" value={search} onChangeText={setSearch} autoCorrect={false} />
          <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => router.push("/vault-withdraw")}>
            Send to a phone number instead
          </Button>
          <Text variant="caption" className="mb-stack mt-inline">
            Paying a mobile money number is a withdrawal: Admin approves it, then Finance pays the number you give.
          </Text>
        </>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={touch}>
        <Stack.Screen options={{ headerShown: true, title: "Send money", headerBackTitle: "Vault" }} />
        {step === "who" ? (
          <FlatList
            data={desk && !desk.closed ? found : []}
            keyExtractor={(entry) => entry.id}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[readable, padding]}
            ListHeaderComponent={top}
            ListEmptyComponent={
              desk && !desk.closed ? <Text variant="caption">{search ? "Nobody matches that search." : "No fellow employees can receive money yet."}</Text> : undefined
            }
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Send to ${item.name}, account ${item.account}`}
                onPress={() => {
                  setPerson(item);
                  setProblem(null);
                  setStep("amount");
                }}
                className={`min-h-[60px] justify-center bg-card px-inset py-stack active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === found.length - 1 ? "rounded-b-card" : ""}`}
              >
                <Text className="font-body-medium" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="caption">{item.account}</Text>
              </Pressable>
            )}
          />
        ) : (
          <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, padding]}>
            {step === "amount" && desk && person ? (
              <View className="gap-item">
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Sending to</Text>
                  <Text className="mt-inline font-body-semibold">{person.name}</Text>
                  <Text variant="caption">{person.account}</Text>
                  <Button
                    variant="ghost"
                    className="mt-stack"
                    disabled={busy}
                    onPress={() => {
                      setProblem(null);
                      setStep("who");
                    }}
                  >
                    Choose someone else
                  </Button>
                </View>
                <View>
                  <Text variant="caption">You can send</Text>
                  <Text accessibilityLabel={`You can send ${ugx(desk.ownMoney)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 32, lineHeight: 40 }}>
                    {ugx(desk.ownMoney)}
                  </Text>
                  {desk.overdraft > 0 ? (
                    <Text variant="caption" className="mt-inline">
                      Plus up to {ugx(desk.overdraft)} from your overdraft, with a 2.75% fee.
                    </Text>
                  ) : null}
                </View>
                {desk.note ? (
                  <View className="rounded-card bg-primary/10 p-inset">
                    <Text>{desk.note}</Text>
                  </View>
                ) : null}
                <View>
                  <Text className="mb-stack font-body-medium">Amount</Text>
                  <Input
                    accessibilityLabel="Amount"
                    placeholder={`From ${ugx(desk.minimum)}`}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={amountText}
                    onChangeText={(text) => {
                      setAmountText(text);
                      setAgreed(false);
                      setProblem(null);
                    }}
                  />
                </View>
                {shown?.problem ? (
                  <Text accessibilityRole="alert" className="text-destructive">
                    {shown.problem}
                  </Text>
                ) : null}
                {shown && !shown.problem && usesOverdraft ? (
                  <View className="rounded-card bg-card p-inset">
                    <Text className="font-body-semibold">This uses your overdraft</Text>
                    <Lines
                      rows={[
                        ["From your wallet", shown.fromWallet],
                        ["From your overdraft", shown.fromOverdraft],
                        ["Access fee (2.75%)", shown.fee],
                        ["Overdraft owed afterwards", shown.owedAfter],
                      ]}
                    />
                    <Text variant="caption" className="mt-stack">
                      The amount owed is charged 1.2% a day until it is cleared.
                    </Text>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: agreed }}
                      accessibilityLabel="I agree to use my overdraft for this transfer"
                      onPress={() => {
                        setAgreed((value) => !value);
                        setProblem(null);
                      }}
                      className="mt-stack min-h-[48px] flex-row items-center gap-item active:opacity-70"
                    >
                      <View className={`h-6 w-6 items-center justify-center rounded-md border-2 ${agreed ? "border-primary bg-primary" : "border-border"}`}>
                        {agreed ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primaryForeground} /> : null}
                      </View>
                      <Text className="flex-1">I agree to use my overdraft for this transfer.</Text>
                    </Pressable>
                  </View>
                ) : null}
                <Text variant="caption">The money arrives at once and both of you get a text and an email. A transfer can be reversed only through Administration.</Text>
              </View>
            ) : null}
            {step === "done" ? (
              <View className="gap-item">
                <Text accessibilityRole="header" variant="title">
                  Money sent
                </Text>
                <View className="rounded-card bg-card p-inset">
                  <Text>{done}</Text>
                  <Text variant="caption" className="mt-stack">
                    Reference {reference.current}
                  </Text>
                </View>
                <Button className="min-h-[48px]" onPress={() => (router.canGoBack() ? router.back() : router.replace("/vault"))}>
                  Back to my vault
                </Button>
              </View>
            ) : null}
          </ScrollView>
        )}
        {step === "amount" && desk && person ? (
          <PinnedBar
            label={amount === null ? "Send" : `Send ${ugx(amount)}`}
            busy={busy}
            disabled={amount === null || Boolean(shown?.problem) || (usesOverdraft && !agreed)}
            problem={problem}
            onPress={() => void send()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function Lines({ rows }: { rows: [string, number][] }) {
  return (
    <View className="mt-stack">
      {rows.map(([label, value], index) => (
        <View key={label} className={`min-h-[40px] flex-row items-center gap-item py-inline ${index === 0 ? "" : "border-t-hairline border-border"}`}>
          <Text className="flex-1">{label}</Text>
          <Text className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
            {ugx(value)}
          </Text>
        </View>
      ))}
    </View>
  );
}
