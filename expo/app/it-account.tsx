import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { changeItAccountPermissions, getItAccount, setItAccountStatus, type GetItAccountOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { permissionDiff } from "@/lib/it-form";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; account: GetItAccountOutput };
type Step = "view" | "disable" | "enable" | "review";

export default function ItAccountScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [chosen, setChosen] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("view");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return setState({ kind: "error", message: "This account could not be found." });
      if (!quiet) setState({ kind: "loading" });
      try {
        const account = await getItAccount({ id });
        setState({ kind: "ready", account });
        setChosen(account.permissions);
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        setState({ kind: "error", message: failureWords(error, "open this account", "user accounts") });
      }
    },
    [id, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const account = state.kind === "ready" ? state.account : null;
  const diff = account ? permissionDiff(account.permissions, chosen) : { add: [], remove: [] };
  const changed = diff.add.length + diff.remove.length;
  const locked = account?.permissionsLocked ?? null;

  const toggle = (permission: string) => {
    if (locked || busy) return;
    tick();
    setNote(null);
    setProblem(null);
    setChosen((now) => (now.includes(permission) ? now.filter((p) => p !== permission) : [...now, permission]));
  };

  const finish = async (run: () => Promise<{ ok: boolean; message: string }>, what: string) => {
    setBusy(true);
    setProblem(null);
    try {
      const answer = await run();
      if (!answer.ok) {
        setProblem(answer.message);
        setStep("view");
        return void load(true);
      }
      success();
      setNote(answer.message);
      setStep("view");
      setReason("");
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(`${failureWords(error, what, "this account")} Open the account again to see whether it changed.`);
      setStep("view");
    } finally {
      setBusy(false);
    }
  };

  const press = () => {
    if (!account || busy) return;
    if (step === "view") return setStep("review");
    if (step === "review") return void finish(() => changeItAccountPermissions({ id: account.id, add: diff.add, remove: diff.remove, seen: account.permissions }), "save the access");
    if (step === "enable") return void finish(() => setItAccountStatus({ id: account.id, disable: false }), "enable the account");
    if (reason.trim().length < 5) return setProblem("Give the reason for disabling this account.");
    return void finish(() => setItAccountStatus({ id: account.id, disable: true, reason: reason.trim() }), "disable the account");
  };

  const barLabel = step === "review" ? "Confirm and save access" : step === "disable" ? "Confirm and disable" : step === "enable" ? "Confirm and enable" : `Review ${changed} ${changed === 1 ? "change" : "changes"}`;
  const showBar = account && (step !== "view" || changed > 0);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: account?.name ?? "Account", headerBackTitle: "Accounts" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: showBar ? space.group : insets.bottom + space.group }]}
        >
          {state.kind === "loading" ? <View accessibilityLabel="Loading the account" className="min-h-[240px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load(false)}>
                Try again
              </Button>
            </View>
          ) : null}
          {account ? (
            <View className="gap-item">
              {note ? (
                <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">{note}</Text>
                </View>
              ) : null}
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{account.name}</Text>
                <Text variant="caption">{account.email}</Text>
                <Text variant="caption">{[account.role, account.position, account.department].filter(Boolean).join(" · ")}</Text>
                <Text className={account.disabled ? "mt-stack font-body-semibold text-destructive" : "mt-stack font-body-semibold"}>
                  {account.disabled ? "Disabled" : account.active ? "Active" : "Not active"}
                  {account.canSignIn ? "" : ", no sign-in yet"}
                </Text>
                {account.disabled && account.disabledReason ? <Text variant="caption">Reason: {account.disabledReason}</Text> : null}
                {account.disabled && account.disabledAt ? <Text variant="caption">Since {ugandaTime(account.disabledAt)}</Text> : null}
                {account.isSelf ? (
                  <Text variant="caption" className="mt-stack">
                    This is your own account. Another administrator must change it.
                  </Text>
                ) : step === "view" ? (
                  <Button variant="tinted" className="mt-item min-h-[48px]" disabled={busy} onPress={() => { setProblem(null); setNote(null); setStep(account.disabled ? "enable" : "disable"); }}>
                    {account.disabled ? "Enable this account" : "Disable this account"}
                  </Button>
                ) : null}
              </View>

              {step === "disable" || step === "enable" ? (
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Check before you confirm</Text>
                  <Text className="mt-inline font-body-semibold">{step === "disable" ? `Disable ${account.name}'s account` : `Enable ${account.name}'s account`}</Text>
                  <Text className="mt-inline">
                    {step === "disable" ? "They are signed out and cannot use the website or the app until the account is enabled again. They are told by text, with the reason." : "They can sign in again and are told by text."}
                  </Text>
                  {step === "disable" ? (
                    <View className="mt-item">
                      <Text variant="caption">Reason (sent to them)</Text>
                      <Input accessibilityLabel="Reason for disabling" className="mt-inline" placeholder="e.g. Left the company" value={reason} onChangeText={setReason} maxLength={300} />
                    </View>
                  ) : null}
                  <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => { setStep("view"); setProblem(null); }}>
                    Cancel
                  </Button>
                </View>
              ) : null}

              {step === "review" ? (
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Check before you confirm</Text>
                  {diff.add.length > 0 ? (
                    <View className="mt-stack">
                      <Text className="font-body-semibold">Switch on</Text>
                      {diff.add.map((p) => (
                        <Text key={p}>{p.replace(":", ": ")}</Text>
                      ))}
                    </View>
                  ) : null}
                  {diff.remove.length > 0 ? (
                    <View className="mt-stack">
                      <Text className="font-body-semibold text-destructive">Switch off</Text>
                      {diff.remove.map((p) => (
                        <Text key={p}>{p.replace(":", ": ")}</Text>
                      ))}
                    </View>
                  ) : null}
                  <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => setStep("view")}>
                    Change
                  </Button>
                </View>
              ) : null}

              {step === "view" ? (
                <View className="gap-item">
                  <Text className="mt-stack font-body-semibold">Access</Text>
                  {locked ? (
                    <View className="rounded-card bg-card p-inset">
                      <Text>{locked}</Text>
                    </View>
                  ) : (
                    <Text variant="caption">Tap to switch a department or one action on or off, then review. Role changes are on the website.</Text>
                  )}
                  {account.groups.map((group) => (
                    <View key={group.module} className="rounded-card bg-card p-inset">
                      <Text className="font-body-semibold">{group.module}</Text>
                      <View className="mt-stack flex-row flex-wrap gap-stack">
                        <Chip label="Whole department" full={`${group.module}, whole department`} on={chosen.includes(group.module)} off={Boolean(locked)} onPress={() => toggle(group.module)} />
                        {group.actions.map((a) => (
                          <Chip key={a.action} label={a.action} full={`${group.module}, ${a.action}`} on={chosen.includes(`${group.module}:${a.action}`)} off={Boolean(locked)} onPress={() => toggle(`${group.module}:${a.action}`)} />
                        ))}
                      </View>
                    </View>
                  ))}
                  {account.otherPermissions.length > 0 ? (
                    <View className="rounded-card bg-card p-inset">
                      <Text className="font-body-semibold">Other saved access</Text>
                      <Text variant="caption">{account.otherPermissions.map((p) => (p === "*" ? "Full access" : p)).join(", ")}. Not changed from the phone.</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {!showBar && problem ? (
                <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
                  <Text className="text-destructive">{problem}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        {showBar ? <PinnedBar label={barLabel} busy={busy} problem={problem} onPress={press} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function Chip({ label, full, on, off, onPress }: { label: string; full: string; on: boolean; off: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={full}
      aria-checked={on}
      accessibilityState={{ checked: on, disabled: off }}
      disabled={off}
      onPress={onPress}
      className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-input active:bg-secondary"} ${off ? "opacity-50" : ""}`}
    >
      <Text className={on ? "font-body-semibold text-primary-foreground" : "font-body-medium"}>{label}</Text>
    </Pressable>
  );
}
