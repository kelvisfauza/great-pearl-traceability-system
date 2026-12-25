import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { decideWalletOp, getWalletOps, type GetWalletOpsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { confirmOnPhone } from "@/lib/quick-signin";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";
import { kindName, statusName } from "@/lib/wallet-op-names";

type Op = GetWalletOpsOutput["waiting"][number];
type Row = { key: string; heading: string } | { key: string; op: Op; open: boolean };
type Step = "approve" | "code" | "reject";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetWalletOpsOutput };

/** Administrators' wallet operations: what is waiting, what was done lately, and the way to start a new one. */
export default function WalletOpsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getWalletOps() });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the wallet operations", "Wallet operations") });
      }
    },
    [recheckSession],
  );
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(loaded.current);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const pick = (id: string) => {
    setPicked(picked === id ? null : id);
    setStep(null);
    setText("");
    setProblem(null);
  };
  const begin = (next: Step) => {
    setStep(next);
    setText("");
    setProblem(null);
  };

  const send = async (op: Op, decision: Step) => {
    if (busy) return;
    if (decision === "reject" && text.trim().length < 3) return setProblem("Write the reason for rejecting it.");
    if (decision === "code" && !/^\d{4,8}$/.test(text.trim())) return setProblem("Enter the code that was texted to the wallet owner.");
    setBusy(true);
    setProblem(null);
    try {
      if (decision !== "reject" && phase.kind === "ready") {
        const confirmed = await confirmOnPhone(phase.staff.email, "Confirm this wallet operation");
        if (confirmed === "cancelled") return setProblem("Confirm with your fingerprint or face to go on.");
      }
      const result = await decideWalletOp({ id: op.id, decision, ...(decision === "code" ? { code: text.trim() } : {}), ...(decision === "reject" ? { reason: text.trim() } : {}) });
      if (result.state === "refused") return setProblem(result.message);
      setPicked(null);
      setStep(null);
      toast.show({ message: result.message, symbol: result.state === "unknown" ? "exclamationmark.triangle" : "checkmark.circle", duration: 7000 });
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      // The answer was lost, not the operation: it may have gone through.
      setProblem(decision === "reject" ? "That was not saved. Check your connection and try again." : "We could not tell whether this went through. Look at the list before trying again.");
      void load(true);
    } finally {
      setBusy(false);
    }
  };

  const rows: Row[] = desk
    ? [
        { key: "h-waiting", heading: `Waiting (${desk.waiting.length})` },
        ...desk.waiting.map((op) => ({ key: op.id, op, open: true })),
        ...(desk.recent.length > 0 ? [{ key: "h-recent", heading: "Done lately" }] : []),
        ...desk.recent.map((op) => ({ key: op.id, op, open: false })),
      ]
    : [];

  const header = (
    <View>
      <Text variant="caption">Credit, debit, transfer or withdraw from a staff member's wallet. The wallet owner is told by text and email each time.</Text>
      <Button className="mt-item min-h-[48px]" disabled={!desk} onPress={() => router.push("/wallet-op-new")}>
        New wallet operation
      </Button>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading wallet operations" className="mt-group gap-stack">
          <View className="min-h-[72px] rounded-card bg-muted" />
          <View className="min-h-[72px] rounded-card bg-muted" />
          <View className="min-h-[72px] rounded-card bg-muted" />
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="mt-group rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Wallet operations", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          renderItem={({ item }) => {
            if ("heading" in item) {
              return (
                <View className="mb-stack mt-group">
                  <Text variant="caption" className="font-body-semibold">
                    {item.heading}
                  </Text>
                  {item.key === "h-waiting" && desk?.waiting.length === 0 ? (
                    <Text variant="caption" className="mt-stack">
                      Nothing is waiting. Operations that need an approval or a code appear here.
                    </Text>
                  ) : null}
                </View>
              );
            }
            const { op } = item;
            const chosen = picked === op.id;
            const acts = item.open && (op.canApprove || op.canEnterCode || op.canReject);
            return (
              <View className="mb-stack rounded-card bg-card px-inset py-stack">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: chosen }}
                  accessibilityLabel={`${kindName(op.kind)}, ${op.person}, ${ugx(op.amount)}, ${statusName(op.status)}`}
                  onPress={() => pick(op.id)}
                  className="min-h-[56px] flex-row items-center gap-item active:opacity-70"
                >
                  <View className="flex-1">
                    <Text className="font-body-semibold">
                      {kindName(op.kind)}: {op.person}
                    </Text>
                    <Text variant="caption">
                      {statusName(op.status)}
                      {op.to ? `, to ${op.to}` : ""}
                    </Text>
                  </View>
                  <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                    {ugx(op.amount)}
                  </Text>
                </Pressable>
                {chosen ? (
                  <View className="border-t-hairline border-border pt-stack">
                    <Text variant="caption" className="text-foreground">
                      {op.reason}
                    </Text>
                    <Text variant="caption" className="mt-inline">
                      Started by {op.by} on {ugandaDateTime(op.at)}
                      {op.fee > 0 ? `. Service charge ${ugx(op.fee)}` : ""}
                    </Text>
                    {op.note ? (
                      <Text variant="caption" className="mt-inline text-destructive">
                        {op.note}
                      </Text>
                    ) : null}
                    {item.open && op.status === "awaiting_finance" ? (
                      <Text variant="caption" className="mt-inline">
                        Approved. Finance releases it from the website.
                      </Text>
                    ) : null}
                    {item.open && op.status === "pending" && !op.canApprove && !op.canEnterCode ? (
                      <Text variant="caption" className="mt-inline">
                        You started this one, so another administrator has to approve it.
                      </Text>
                    ) : null}
                    {acts && step === null ? (
                      <View className="mt-item flex-row gap-item">
                        {op.canReject ? (
                          <Button variant="tinted" className="min-h-[48px] flex-1" disabled={busy} onPress={() => begin("reject")}>
                            Reject
                          </Button>
                        ) : null}
                        {op.canEnterCode ? (
                          <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => begin("code")}>
                            Enter code
                          </Button>
                        ) : null}
                        {op.canApprove ? (
                          <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => begin("approve")}>
                            Approve
                          </Button>
                        ) : null}
                      </View>
                    ) : null}
                    {acts && step ? (
                      <View className="mt-item">
                        {step === "approve" ? (
                          <Text>
                            Approve this {kindName(op.kind).toLowerCase()} of {ugx(op.amount)} for {op.person}?
                          </Text>
                        ) : (
                          <Input
                            accessibilityLabel={step === "code" ? "Code from the wallet owner" : "Reason for rejecting"}
                            placeholder={step === "code" ? "Code texted to the wallet owner" : "Why it is rejected"}
                            keyboardType={step === "code" ? "number-pad" : "default"}
                            value={text}
                            maxLength={step === "code" ? 8 : 300}
                            onChangeText={(value) => {
                              setText(value);
                              setProblem(null);
                            }}
                          />
                        )}
                        {problem ? (
                          <Text accessibilityRole="alert" className="mt-stack text-destructive">
                            {problem}
                          </Text>
                        ) : null}
                        <View className="mt-item flex-row gap-item">
                          <Button variant="tinted" className="min-h-[48px] flex-1" disabled={busy} onPress={() => setStep(null)}>
                            Cancel
                          </Button>
                          <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => void send(op, step)}>
                            {busy ? "Sending" : step === "approve" ? "Yes, approve" : step === "code" ? "Confirm code" : "Reject it"}
                          </Button>
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
