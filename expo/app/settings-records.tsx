import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getSettingsRecords, type GetSettingsRecordsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Desk = GetSettingsRecordsOutput;
type Row = Desk["rows"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };
const TONE: Record<string, string> = { good: "text-primary", warn: "text-foreground", bad: "text-destructive", plain: "text-muted-foreground" };

/** A view-only list from System Settings: message checks, audit history or payout status. */
export default function SettingsRecordsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return setState({ kind: "error", message: "This list could not be opened." });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getSettingsRecords({ id }) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load this list", "System Settings") });
      }
    },
    [id, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const term = search.trim().toLowerCase();
  const rows = (desk?.rows ?? []).filter((row) => !term || `${row.title} ${row.detail ?? ""} ${row.extra ?? ""} ${row.badge ?? ""}`.toLowerCase().includes(term));

  const header = (
    <View className="mb-item gap-item">
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading this list" className="gap-item">
          <View className="min-h-[96px] rounded-card bg-muted" />
          <View className="min-h-[72px] rounded-card bg-muted" />
          <View className="min-h-[72px] rounded-card bg-muted" />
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
      {desk ? (
        <>
          <Text>{desk.intro}</Text>
          <View className="flex-row flex-wrap gap-stack">
            {desk.counts.map((count) => (
              <View key={count.label} className="min-w-[45%] flex-1 rounded-card bg-card p-inset">
                <Text variant="caption">{count.label}</Text>
                <Text className="mt-inline font-body-semibold">{count.value}</Text>
              </View>
            ))}
          </View>
          <Input accessibilityLabel="Search this list" placeholder="Search" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
        </>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: desk?.title ?? "Settings", headerBackTitle: "Settings" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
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
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text>{term ? "Nothing matches that search." : "Nothing has been recorded here yet."}</Text>
                {term ? (
                  <Button variant="ghost" className="mt-stack" onPress={() => setSearch("")}>
                    Clear search
                  </Button>
                ) : null}
              </View>
            ) : undefined
          }
          ItemSeparatorComponent={Gap}
          contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          renderItem={({ item }) => <RecordRow row={item} />}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function RecordRow({ row }: { row: Row }) {
  return (
    <View className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-medium">{row.title}</Text>
        {row.badge ? <Text className={`font-body-semibold ${TONE[row.tone] ?? TONE["plain"]}`}>{row.badge}</Text> : null}
      </View>
      {row.detail ? <Text variant="caption">{row.detail}</Text> : null}
      {row.extra ? (
        <Text variant="caption" className={row.tone === "bad" && !row.badge?.startsWith("Blocked") ? "text-destructive" : undefined}>
          {row.extra}
        </Text>
      ) : null}
      {row.when ? <Text variant="caption">{ugandaDateTime(row.when)}</Text> : null}
    </View>
  );
}
