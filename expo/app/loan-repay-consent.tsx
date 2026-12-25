import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { decideMyRepaymentRequest, listMyRepaymentRequests, type ListMyRepaymentRequestsOutput } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Request = ListMyRepaymentRequestsOutput["requests"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; requests: Request[] };

/** A loan repayment an administrator asked for from the person's wallet: nothing is taken unless they approve here. */
export default function LoanRepayConsentScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [needsVault, setNeedsVault] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", requests: (await listMyRepaymentRequests()).requests });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the repayment request", "Loans") });
      }
    },
    [recheckSession],
  );
  // Coming back from the vault's PIN step shows the request again, ready to approve.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(false);
    }, [load, ready]),
  );
  useDoorbell("loan_repayment_requests_changed", () => {
    if (ready && !busy) void load(true);
  });

  if (!ready) return <Redirect href="/" />;

  const decide = async (request: Request, approve: boolean) => {
    if (busy) return;
    setBusy(request.id);
    setProblem(null);
    setNeedsVault(false);
    try {
      const result = await decideMyRepaymentRequest({ id: request.id, approve, seenAmount: request.amount });
      if (!result.ok) {
        setProblem(result.message);
        setNeedsVault(result.needsVault === true);
        // A changed amount is shown before the person is asked again.
        if (!result.needsVault) await load(true);
        return;
      }
      setDone(approve && result.amount !== null ? `${ugx(result.amount)} was paid off your loan from your wallet.${result.remaining !== null ? (result.remaining > 0 ? ` You still owe ${ugx(result.remaining)}.` : " Your loan is fully repaid.") : ""}` : result.message);
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      // The answer was lost, so the request is read again: it says whether the payment was taken.
      setProblem("We could not confirm that. Check below whether the request is still waiting before trying again.");
      await load(true);
    } finally {
      setBusy(null);
    }
  };

  const requests = state.kind === "ready" ? state.requests : [];
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Loan repayment", headerBackTitle: "Home" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
      >
        {done ? (
          <View accessibilityRole="alert" className="mb-item rounded-card bg-primary/15 p-inset">
            <Text className="font-body-semibold">{done}</Text>
          </View>
        ) : null}
        {problem ? (
          <View accessibilityRole="alert" className="mb-item rounded-card bg-card p-inset">
            <Text className="text-destructive">{problem}</Text>
            {needsVault ? (
              <Button className="mt-item" onPress={() => router.push("/vault")}>
                Open my vault
              </Button>
            ) : null}
          </View>
        ) : null}
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading the repayment request" className="min-h-[220px] rounded-card bg-muted" />
        ) : state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            <Button className="mt-item" onPress={() => void load(false)}>
              Try again
            </Button>
          </View>
        ) : requests.length === 0 ? (
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">Nothing is waiting for your approval</Text>
            <Text variant="caption" className="mt-inline">
              When an administrator asks to repay your loan from your wallet, the request shows here for you to approve or decline.
            </Text>
          </View>
        ) : (
          requests.map((request) => {
            const short = request.amount > request.walletAvailable;
            return (
              <View key={request.id} className="mb-item rounded-card bg-card p-inset">
                <Text variant="caption">{request.by} asks to repay from your wallet</Text>
                <Text className="font-display text-foreground" style={{ fontSize: 34, lineHeight: 42 }}>
                  {ugx(request.amount)}
                </Text>
                <Text variant="caption" className="mt-item">
                  Your loan needs {ugx(request.owed)} to close today. Your wallet has {ugx(request.walletAvailable)} for this payment.
                </Text>
                <Text variant="caption" className="mt-inline">
                  Asked on {ugandaDateTime(request.at)}. It lapses on {ugandaDateTime(request.expiresAt)} if you do nothing, and nothing is taken.
                </Text>
                {short ? (
                  <Text accessibilityRole="alert" className="mt-item text-destructive">
                    Your wallet does not have enough for this payment, so it cannot be approved now.
                  </Text>
                ) : null}
                <View className="mt-item flex-row gap-item">
                  <Button variant="tinted" className="flex-1" disabled={busy !== null} onPress={() => void decide(request, false)}>
                    Decline
                  </Button>
                  <Button className="flex-1" disabled={busy !== null || short} onPress={() => void decide(request, true)}>
                    {busy === request.id ? "Saving" : "Approve"}
                  </Button>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
