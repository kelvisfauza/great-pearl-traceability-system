import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getItDesk, setMaintenance, type GetItDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetItDeskOutput };
type Back = "none" | "1" | "2" | "4" | "8";
const BACK: { value: Back; label: string }[] = [
  { value: "none", label: "No time given" },
  { value: "1", label: "In 1 hour" },
  { value: "2", label: "In 2 hours" },
  { value: "4", label: "In 4 hours" },
  { value: "8", label: "In 8 hours" },
];

export default function ItMaintenanceScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reason, setReason] = useState("");
  const [back, setBack] = useState<Back>("none");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", desk: await getItDesk() });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load the maintenance switch", "the IT Department") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const m = desk?.maintenance;
  const on = m?.on ?? false;

  const press = async () => {
    if (busy || !desk) return;
    setProblem(null);
    if (!confirming) return setConfirming(true);
    setBusy(true);
    try {
      const backAt = back === "none" ? null : new Date(Date.now() + Number(back) * 3_600_000).toISOString();
      const answer = await setMaintenance(on ? { on: false } : { on: true, ...(reason.trim() ? { reason: reason.trim() } : {}), ...(backAt ? { backAt } : {}) });
      setState({ kind: "ready", desk: { ...desk, maintenance: answer.maintenance } });
      setConfirming(false);
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
      setReason("");
      setBack("none");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setConfirming(false);
      setProblem(`${failureWords(error, "switch maintenance", "the maintenance switch")} Pull this screen up again to see whether it changed.`);
      void load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Maintenance", headerBackTitle: "IT" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {state.kind === "loading" ? <View accessibilityLabel="Loading the maintenance switch" className="min-h-[160px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}
          {desk && m ? (
            <View className="gap-item">
              <View className="rounded-card bg-card p-inset">
                <Text variant="caption">Published site</Text>
                <Text className={on ? "mt-inline font-display text-destructive" : "mt-inline font-display text-foreground"} style={{ fontSize: 30, lineHeight: 38 }}>
                  {on ? "Maintenance is on" : "Maintenance is off"}
                </Text>
                {on && m.reason ? <Text className="mt-inline">{m.reason}</Text> : null}
                {on && m.backAt ? <Text variant="caption">Expected back {ugandaTime(m.backAt)}</Text> : null}
                {m.scheduledOn ? (
                  <Text variant="caption" className="mt-stack">
                    Scheduled downtime is running{m.scheduledBackAt ? ` until ${ugandaTime(m.scheduledBackAt)}` : ""}. It ends by itself.
                  </Text>
                ) : null}
              </View>
              {done ? (
                <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">{done}</Text>
                </View>
              ) : null}
              {!desk.isAdministrator ? (
                <View className="rounded-card bg-card p-inset">
                  <Text>Only administrators can switch maintenance.</Text>
                </View>
              ) : confirming ? (
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Check before you confirm</Text>
                  <Text className="mt-inline font-body-semibold">{on ? "Turn maintenance off" : "Turn maintenance on"}</Text>
                  <Text className="mt-inline">
                    {on
                      ? "Staff can sign in to the published site again. Scheduled downtime still applies."
                      : "Everyone is signed out of the published site and it stays closed until maintenance is turned off. A recovery code and PIN go by text to the authorized administrator."}
                  </Text>
                  {!on ? <Text variant="caption">{`Reason: ${reason.trim() || "System maintenance in progress"}. ${BACK.find((b) => b.value === back)?.label ?? ""}.`}</Text> : null}
                  <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => setConfirming(false)}>
                    Change
                  </Button>
                </View>
              ) : !on ? (
                <View className="gap-item">
                  <View>
                    <Text variant="caption">Reason shown to staff (optional)</Text>
                    <Input accessibilityLabel="Reason" className="mt-inline" placeholder="e.g. Upgrading the payment service" value={reason} onChangeText={setReason} maxLength={300} />
                  </View>
                  <Text variant="caption">Expected back online</Text>
                  <Choice label="Expected back online" wrap value={back} onChange={setBack} options={BACK} />
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        {desk?.isAdministrator ? (
          <PinnedBar label={confirming ? (on ? "Confirm and turn off" : "Confirm and turn on") : on ? "Turn maintenance off" : "Review"} busy={busy} problem={problem} onPress={() => void press()} />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
