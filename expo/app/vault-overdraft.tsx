import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { changeMyOverdraft, getMyOverdraft, type GetMyOverdraftOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetMyOverdraftOutput;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

const KINDS: Record<string, string> = { draw: "Used", fee: "Access fee", interest: "Daily charge", recovery: "Repaid", penalty: "Late charge" };
const kindLabel = (kind: string) => KINDS[kind] ?? kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export default function VaultOverdraftScreen() {
  const { ready, open, touch, failure } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getMyOverdraft() });
    } catch (error) {
      const message = failure(error, "load your overdraft");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const account = desk?.account ?? null;

  const change = async (action: "activate" | "close") => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await changeMyOverdraft({ action });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      await load();
    } catch (error) {
      setProblem(failure(error, "tell whether that went through"));
    } finally {
      setBusy(false);
    }
  };

  // Closing is rare and cannot be undone from here without a new limit, so it asks first.
  const confirmClose = () => {
    if (Platform.OS === "web") return void change("close");
    Alert.alert("Close your overdraft?", "You can turn it on again later if a limit is available.", [
      { text: "Keep it", style: "cancel" },
      { text: "Close overdraft", style: "destructive", onPress: () => void change("close") },
    ]);
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your overdraft" className="gap-stack">
          <View className="min-h-[120px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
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
      {problem ? (
        <View accessibilityRole="alert" className="mb-item rounded-card bg-destructive/10 p-inset">
          <Text className="text-destructive">{problem}</Text>
        </View>
      ) : null}

      {desk && account ? (
        <>
          <Text variant="caption">Overdraft you can still use</Text>
          <Text accessibilityLabel={`Overdraft you can still use ${ugx(account.available)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44 }}>
            {ugx(account.available)}
          </Text>
          <View className="mt-item rounded-card bg-card px-inset">
            <Row label="Limit" value={ugx(account.limit)} first />
            <Row label="You owe" value={ugx(account.owed)} />
            {account.charges > 0 ? <Row label="Charges so far" value={ugx(account.charges)} /> : null}
            {account.owed > 0 ? <Row label="Days owing" value={`${Math.max(1, account.daysOwing)} of 30`} /> : null}
          </View>
          {account.frozen ? (
            <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
              <Text className="font-body-semibold text-destructive">Overdraft frozen</Text>
              <Text className="mt-inline text-destructive">What you owe was not cleared within 30 days. New use is paused, and money coming into your wallet clears it first.</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {desk && !account ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Your overdraft is not on</Text>
          <Text className="mt-inline">
            {desk.offered && desk.offered.limit > 0
              ? `Your limit for ${desk.offered.period} is ${ugx(desk.offered.limit)}.`
              : "No limit is available yet. Limits are set on the 1st of each month from your wallet activity."}
          </Text>
          <Button className="mt-item min-h-[48px]" disabled={busy} onPress={() => void change("activate")}>
            {busy ? "Turning on…" : "Turn on overdraft"}
          </Button>
        </View>
      ) : null}

      {desk ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">How it works</Text>
          <Text variant="caption" className="mt-inline">
            It is used only when your wallet runs short on a withdrawal or a transfer. Each use carries a 2.75% access fee, and what you owe is charged 1.2% a day, rising to 10% a day after 5 days. Money coming
            into your wallet clears it first. If it is not cleared in 30 days it is frozen until repaid.
          </Text>
        </View>
      ) : null}

      {desk && account ? (
        <>
          {account.owed <= 0 ? (
            <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={confirmClose}>
              Close my overdraft
            </Button>
          ) : null}
          <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
            Activity
          </Text>
        </>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background" onTouchStart={touch}>
      <Stack.Screen options={{ headerShown: true, title: "Overdraft", headerBackTitle: "Vault" }} />
      <FlatList
        data={account ? (desk?.activity ?? []) : []}
        keyExtractor={(entry) => entry.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        ListHeaderComponent={header}
        ListEmptyComponent={account ? <Text variant="caption">Nothing has been used yet.</Text> : undefined}
        renderItem={({ item, index }) => (
          <View
            className={`min-h-[60px] flex-row items-center gap-item bg-card px-inset py-stack ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === (desk?.activity.length ?? 0) - 1 ? "rounded-b-card" : ""}`}
          >
            <View className="flex-1">
              <Text>{kindLabel(item.kind)}</Text>
              <Text variant="caption">
                {ugandaTime(item.at)} · owed after {ugx(item.owedAfter)}
              </Text>
            </View>
            <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
              {ugx(item.amount)}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

function Row({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  return (
    <View className={`min-h-[44px] flex-row items-center gap-item py-stack ${first ? "" : "border-t-hairline border-border"}`}>
      <Text className="flex-1">{label}</Text>
      <Text className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}
