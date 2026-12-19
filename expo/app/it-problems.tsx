import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { getItProblems, updateItError, type GetItProblemsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Failure = GetItProblemsOutput["errors"][number];
type FailedText = GetItProblemsOutput["failedTexts"][number];
type Item = { kind: "error"; row: Failure } | { kind: "text"; row: FailedText };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: GetItProblemsOutput };
type Tab = "errors" | "texts";
const TABS: { value: Tab; label: string }[] = [
  { value: "errors", label: "Errors" },
  { value: "texts", label: "Failed texts" },
];
const SEVERITY: Record<string, string> = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };

export default function ItProblemsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("errors");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await getItProblems() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the errors", "the IT Department") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;
  const items: Item[] = !data ? [] : tab === "errors" ? data.errors.map((row) => ({ kind: "error", row })) : data.failedTexts.map((row) => ({ kind: "text", row }));

  const mark = async (id: string, status: "investigating" | "resolved") => {
    if (busy) return;
    setBusy(id);
    setNote(null);
    try {
      const answer = await updateItError({ id, status });
      setNote(answer.message);
      if (answer.ok) success();
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setNote(failureWords(error, "save that", "this"));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <View className="mb-item gap-item">
      <Choice label="Show" value={tab} onChange={setTab} options={TABS} />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading errors" className="gap-stack">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[120px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {note ? (
        <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
          <Text>{note}</Text>
        </View>
      ) : null}
      {data ? (
        <Text variant="caption">
          {tab === "errors"
            ? `${data.openErrors.toLocaleString("en-US")} unresolved${data.openErrors > data.errors.length ? `. Showing the newest ${data.errors.length}` : ""}`
            : `${data.failedTextsThisWeek.toLocaleString("en-US")} failed in the last 7 days${data.failedTextsThisWeek > data.failedTexts.length ? `. Showing the newest ${data.failedTexts.length}` : ""}`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Errors and failed texts", headerBackTitle: "IT" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => `${item.kind}-${item.row.id}`}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              void load(true).finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={header}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          data ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{tab === "errors" ? "No unresolved errors." : "No texts failed in the last 7 days."}</Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        renderItem={({ item }) =>
          item.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">{item.row.title}</Text>
                <Text className={item.row.severity === "high" || item.row.severity === "critical" ? "font-body-semibold text-destructive" : "text-muted-foreground"}>{SEVERITY[item.row.severity] ?? "Other"}</Text>
              </View>
              {item.row.what ? <Text className="mt-inline">{item.row.what}</Text> : null}
              <Text variant="caption">{[item.row.where, item.row.person, ugandaTime(item.row.at)].filter(Boolean).join(" · ")}</Text>
              <View className="mt-item flex-row gap-stack">
                {item.row.status === "open" ? (
                  <Button variant="tinted" className="min-h-[48px] flex-1" disabled={busy !== null} accessibilityLabel={`Looking into ${item.row.title}`} onPress={() => void mark(item.row.id, "investigating")}>
                    Looking into it
                  </Button>
                ) : (
                  <Text variant="caption" className="flex-1 self-center">
                    Being looked into
                  </Text>
                )}
                <Button className="min-h-[48px] flex-1" disabled={busy !== null} accessibilityLabel={`Resolve ${item.row.title}`} onPress={() => void mark(item.row.id, "resolved")}>
                  {busy === item.row.id ? "Saving" : "Resolved"}
                </Button>
              </View>
            </View>
          ) : (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">{item.row.name ?? "Unnamed recipient"}</Text>
                <Text className="text-muted-foreground">{ugandaTime(item.row.at)}</Text>
              </View>
              <Text variant="caption">{[item.row.phoneEnding ? `Number ending ${item.row.phoneEnding}` : null, item.row.kind].filter(Boolean).join(" · ") || "No details saved"}</Text>
              <Text className="mt-inline">{item.row.reason ?? "No reason was saved for this failure."}</Text>
            </View>
          )
        }
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
