import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { createWalletOp, getWalletOps, type GetWalletOpsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { confirmOnPhone } from "@/lib/quick-signin";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";
import { kindName } from "@/lib/wallet-op-names";
import { walletOpCharge } from "@/lib/wallet-op-rules";

type Person = GetWalletOpsOutput["staff"][number];
type Kind = "credit" | "debit" | "transfer" | "withdraw";
type Confirm = "now" | "second_admin" | "owner_code";
type Payout = "mobile" | "cash";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetWalletOpsOutput };

const KINDS: { value: Kind; label: string }[] = [
  { value: "credit", label: "Credit" },
  { value: "debit", label: "Debit" },
  { value: "transfer", label: "Transfer" },
  { value: "withdraw", label: "Withdraw" },
];
const ABOUT: Record<Kind, string> = {
  credit: "Adds money to the person's wallet.",
  debit: "Takes money out of the person's wallet and back to the company. Nothing is paid out.",
  transfer: "Moves money from one person's wallet to another's.",
  withdraw: "Takes money out of the person's wallet and pays it to them, with the usual service charge.",
};

/** Start a credit, debit, transfer or withdrawal on a staff member's wallet, checked on a review step before it is sent. */
export default function WalletOpNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [kind, setKind] = useState<Kind>("credit");
  const [person, setPerson] = useState<Person | null>(null);
  const [receiver, setReceiver] = useState<Person | null>(null);
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [payout, setPayout] = useState<Payout>("mobile");
  const [overdraft, setOverdraft] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>("second_admin");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; unsure: boolean } | null>(null);
  const ready = phase.kind === "ready";
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const desk = await getWalletOps();
      setState({ kind: "ready", desk });
      if (desk.canRunNow) setConfirm("now");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load the staff list", "Wallet operations") });
    }
  }, [recheckSession]);
  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const fee = amount !== null ? walletOpCharge(kind, amount) : 0;
  // Money into one's own wallet always needs another administrator.
  const intoOwn = (kind === "credit" && person?.me === true) || (kind === "transfer" && receiver?.me === true);
  const ways: { value: Confirm; label: string }[] = [
    ...(desk?.canRunNow && !intoOwn ? [{ value: "now" as const, label: "Do it now" }] : []),
    { value: "second_admin", label: "Another admin approves" },
    ...(!intoOwn ? [{ value: "owner_code" as const, label: "Code from the owner" }] : []),
  ];
  const way = ways.some((option) => option.value === confirm) ? confirm : "second_admin";

  const check = (): string | null => {
    if (!person) return kind === "credit" ? "Choose who receives the money." : "Choose whose wallet the money leaves.";
    if (kind === "transfer" && !receiver) return "Choose who receives the money.";
    if (amount === null || amount <= 0) return "Enter the amount in whole shillings.";
    if (reason.trim().length < 3) return "Write the reason. It is kept with your name.";
    if (kind === "withdraw" && !person.phone) return "This person has no phone number saved, so a withdrawal cannot be recorded for them.";
    if (way === "owner_code" && !person.phone) return "This person has no phone number saved, so a code cannot be texted to them.";
    return null;
  };

  const press = async () => {
    if (busy) return;
    const found = check();
    if (found) return setProblem(found);
    setProblem(null);
    if (!reviewing) return setReviewing(true);
    if (!person || amount === null) return;
    setBusy(true);
    try {
      if (way === "now" && phase.kind === "ready") {
        const confirmed = await confirmOnPhone(phase.staff.email, "Confirm this wallet operation");
        if (confirmed === "cancelled") return setProblem("Confirm with your fingerprint or face to go on.");
      }
      const answer = await createWalletOp({
        staffId: person.id,
        kind,
        amount,
        reason: reason.trim(),
        confirm: way,
        ...(kind === "transfer" && receiver ? { toStaffId: receiver.id } : {}),
        ...(kind === "withdraw" ? { payout } : {}),
        ...(kind !== "credit" ? { allowOverdraft: overdraft } : {}),
      });
      if (answer.state === "refused") {
        setReviewing(false);
        return setProblem(answer.message);
      }
      if (answer.state !== "unknown") success();
      setDone({ message: answer.message, unsure: answer.state === "unknown" });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      // The answer was lost, not necessarily the operation.
      setDone({ message: "We could not tell whether this was sent. Look at the list before sending it again.", unsure: true });
    } finally {
      setBusy(false);
    }
  };

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setProblem(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "New wallet operation", headerBackTitle: "Back" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {state.kind === "loading" ? <View accessibilityLabel="Loading the staff list" className="min-h-[220px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}

          {desk && done ? (
            <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done.unsure ? "Not confirmed" : "Sent"}</Text>
              <Text className="mt-inline">{done.message}</Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Back to the list
              </Button>
            </View>
          ) : null}

          {desk && !done && !reviewing ? (
            <View className="gap-item">
              <Choice label="Operation" wrap value={kind} onChange={edit(setKind)} options={KINDS} />
              <Text variant="caption">{ABOUT[kind]}</Text>

              <PersonPicker label={kind === "credit" ? "Who receives it" : "Whose wallet"} staff={desk.staff} value={person} onChange={edit(setPerson)} />
              {kind === "transfer" ? <PersonPicker label="Who receives it" staff={desk.staff.filter((row) => row.id !== person?.id)} value={receiver} onChange={edit(setReceiver)} /> : null}

              <View>
                <Text variant="caption">Amount (UGX)</Text>
                <Input accessibilityLabel="Amount in shillings" className="mt-inline" keyboardType="number-pad" inputMode="numeric" placeholder="e.g. 50,000" value={amountText} onChangeText={edit(setAmountText)} />
              </View>

              {kind === "withdraw" ? (
                <View>
                  <Text variant="caption" className="mb-inline">
                    How it is paid
                  </Text>
                  <Choice
                    label="How it is paid"
                    value={payout}
                    onChange={edit(setPayout)}
                    options={[
                      { value: "mobile", label: "Mobile money" },
                      { value: "cash", label: "Cash" },
                    ]}
                  />
                  <Text variant="caption" className="mt-stack">
                    {payout === "cash" ? "The money is handed over in cash." : person?.phone ? `Sent to their saved number, ${person.phone}.` : "Sent to the number saved on their staff record."}
                  </Text>
                </View>
              ) : null}

              <View>
                <Text variant="caption">Reason</Text>
                <Input accessibilityLabel="Reason" className="mt-inline" placeholder="Why this is being done" value={reason} onChangeText={edit(setReason)} multiline rows={2} maxLength={300} />
              </View>

              {kind !== "credit" ? (
                <View className="min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack">
                  <View className="flex-1">
                    <Text className="font-body-medium">Allow overdraft</Text>
                    <Text variant="caption">If the wallet does not hold enough, the rest is drawn as overdraft with its 2.75% fee.</Text>
                  </View>
                  <Switch accessibilityLabel="Allow overdraft" value={overdraft} onValueChange={edit(setOverdraft)} trackColor={{ true: colors.primary }} />
                </View>
              ) : null}

              <View>
                <Text variant="caption" className="mb-inline">
                  How it is confirmed
                </Text>
                <Choice label="How it is confirmed" wrap value={way} onChange={edit(setConfirm)} options={ways} />
                <Text variant="caption" className="mt-stack">
                  {way === "now"
                    ? "It is done at once on your authority and recorded with your name."
                    : way === "owner_code"
                      ? "The wallet owner is texted a code. Enter it in the list within 15 minutes, then Finance releases it."
                      : intoOwn
                        ? "Money into your own wallet always needs another administrator, then Finance releases it."
                        : "A different administrator approves it, then Finance releases it."}
                </Text>
              </View>
            </View>
          ) : null}

          {desk && !done && reviewing && person && amount !== null ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">Check before you confirm</Text>
              <Text className="mt-inline font-display text-foreground" style={{ fontSize: 32, lineHeight: 40 }}>
                {ugx(amount)}
              </Text>
              <Text className="mt-inline font-body-semibold">
                {kindName(kind)}: {person.name}
              </Text>
              {kind === "transfer" && receiver ? <Text>To {receiver.name}</Text> : null}
              {kind === "withdraw" ? <Text>{payout === "cash" ? "Paid in cash" : `Sent to ${person.phone ?? "their saved number"}`}</Text> : null}
              {fee > 0 ? (
                <Text>
                  Service charge {ugx(fee)}, so {ugx(amount + fee)} leaves the wallet
                </Text>
              ) : null}
              {kind !== "credit" && overdraft ? <Text>Overdraft allowed if the wallet is short</Text> : null}
              <Text variant="caption" className="mt-inline">
                {reason.trim()}
              </Text>
              <Text variant="caption" className="mt-inline">
                {way === "now" ? "Done at once." : way === "owner_code" ? "Waits for the wallet owner's code, then Finance." : "Waits for another administrator, then Finance."}
              </Text>
              <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => setReviewing(false)}>
                Change
              </Button>
            </View>
          ) : null}
        </ScrollView>
        {desk && !done ? <PinnedBar label={!reviewing ? "Review" : way === "now" ? "Confirm and do it now" : "Confirm and send"} busy={busy} problem={problem} onPress={() => void press()} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Finds one staff member by name or wallet number; once chosen, shows them with a way to change. */
function PersonPicker({ label, staff, value, onChange }: { label: string; staff: Person[]; value: Person | null; onChange: (person: Person | null) => void }) {
  const [term, setTerm] = useState("");
  const wanted = term.trim().toLowerCase();
  const found = wanted ? staff.filter((row) => `${row.name} ${row.walletAccount ?? ""}`.toLowerCase().includes(wanted)).slice(0, 6) : [];
  return (
    <View>
      <Text variant="caption">{label}</Text>
      {value ? (
        <View className="mt-inline min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack">
          <View className="flex-1">
            <Text className="font-body-semibold">
              {value.name}
              {value.me ? " (you)" : ""}
            </Text>
            <Text variant="caption">{value.walletAccount ?? "No wallet number"}</Text>
          </View>
          <Button
            variant="ghost"
            className="min-h-[44px]"
            accessibilityLabel={`Change ${label.toLowerCase()}`}
            onPress={() => {
              setTerm("");
              onChange(null);
            }}
          >
            Change
          </Button>
        </View>
      ) : (
        <>
          <Input accessibilityLabel={label} className="mt-inline" placeholder="Search by name or wallet number" value={term} onChangeText={setTerm} autoCorrect={false} />
          {found.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`Choose ${row.name}`}
              onPress={() => onChange(row)}
              className="min-h-[52px] justify-center border-b-hairline border-border py-stack active:opacity-70"
            >
              <Text className="font-body-medium">
                {row.name}
                {row.me ? " (you)" : ""}
              </Text>
              <Text variant="caption">{row.walletAccount ?? "No wallet number"}</Text>
            </Pressable>
          ))}
          {wanted && found.length === 0 ? (
            <Text variant="caption" className="mt-stack">
              No active staff member matches that.
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}
