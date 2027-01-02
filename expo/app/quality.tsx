import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OutboxCard } from "@/components/offline/OutboxCard";
import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, getQualityDesk, type GetQualityDeskOutput } from "@/lib/api.gen";
import { kg, shortDay, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { loadSaved } from "@/lib/offline/saved";
import { sampleDataOn, sampleQuality, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Waiting = GetQualityDeskOutput["waiting"][number];
type Assessment = GetQualityDeskOutput["assessments"][number];
type Row = { kind: "waiting"; item: Waiting } | { kind: "assessed"; item: Assessment };
type Tab = "waiting" | "overdue" | "assessed";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetQualityDeskOutput; savedAt: string | null };

const percent = (value: number) => `${value}%`;

/** "4 days waiting", "Delivered today". */
function waitLabel(item: Waiting): string {
  if (item.daysWaiting === 0) return "Delivered today";
  return `${item.daysWaiting} ${item.daysWaiting === 1 ? "day" : "days"} waiting`;
}

function readings(item: Assessment): string {
  return [
    `Moisture ${percent(item.moisture)}`,
    item.group1 === null ? null : `G1 ${percent(item.group1)}`,
    item.group2 === null ? null : `G2 ${percent(item.group2)}`,
    item.outturn === null ? null : `Outturn ${percent(item.outturn)}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export default function QualityScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("waiting");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  // Store screenshots only: made-up records, with nobody signed in.
  const sample = useSampleData();
  const ready = phase.kind === "ready" || sample;
  // A view-only sign-in sees the queue and none of the ways to assess, receive or approve.
  const viewOnly = phase.kind === "ready" && phase.staff.viewOnly;

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        // The unsearched desk is kept on the phone, and shown with its time when there is no connection.
        const answer = sampleDataOn()
          ? { data: sampleQuality(), savedAt: null }
          : text.trim()
            ? { data: await getQualityDesk({ search: text.trim() }), savedAt: null }
            : await loadSaved("quality-desk", () => getQualityDesk({}));
        // A slower answer to an earlier search never replaces a newer one.
        if (mine !== request.current) return;
        setState({ kind: "ready", desk: answer.data, savedAt: answer.savedAt });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Quality Control."
              : error instanceof BackendUnavailableError
                ? "Quality Control is not available here."
                : "We could not load Quality Control. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  // The first read is immediate; typing waits a moment so each letter does not start a search.
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      void load(search, false);
      return;
    }
    const timer = setTimeout(() => void load(search, true), 350);
    return () => clearTimeout(timer);
  }, [load, ready, search]);

  // Read again on returning to the screen, so work done meanwhile is reflected.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (visited.current) void load(search, true);
      visited.current = true;
      // Only returning to the screen reads again; typing is handled above.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const waiting = desk?.waiting ?? [];
  const overdue = waiting.filter((item) => item.overdue);
  // Waiting deliveries are all on the phone already, so the search narrows them here.
  const words = search.trim().toLowerCase();
  const matches = (item: Waiting) =>
    !words || item.supplier.toLowerCase().includes(words) || item.batchNumber.toLowerCase().includes(words);
  const rows: Row[] =
    tab === "assessed"
      ? (desk?.assessments ?? []).map((item) => ({ kind: "assessed", item }))
      : (tab === "overdue" ? overdue : waiting).filter(matches).map((item) => ({ kind: "waiting", item }));

  const empty = words
    ? { title: "Nothing matches that search", detail: "Try the supplier's name or the batch number." }
    : tab === "assessed"
      ? { title: "No assessments saved yet", detail: "Finished assessments appear here." }
      : tab === "overdue"
        ? { title: "Nothing is overdue", detail: "No delivery has waited more than 3 days." }
        : { title: "Every delivery has been assessed", detail: "New deliveries appear here as Store records them." };

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      {!viewOnly ? <OutboxCard /> : null}
      {desk ? (
        <View className="mb-group">
          <Text variant="caption">Waiting for assessment</Text>
          <Text
            accessibilityLabel={`Waiting for assessment ${waiting.length}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {waiting.length} {waiting.length === 1 ? "delivery" : "deliveries"}
          </Text>
          <Text variant="caption" className="mt-inline">
            {overdue.length === 0 ? "None overdue" : `${overdue.length} waiting more than 3 days`}, {desk.assessedToday}{" "}
            assessed today
          </Text>
        </View>
      ) : null}
      {desk && desk.samplesToReceive != null && !viewOnly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Lab samples, ${desk.samplesToReceive} to receive`}
          onPress={() => router.push("/quality-samples")}
          className={`${desk.approvalsWaiting != null ? "mb-stack" : "mb-group"} min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary`}
        >
          <View className="flex-1">
            <Text className="font-body-medium">Lab samples</Text>
            <Text variant="caption">
              {desk.samplesToReceive === 0 ? "Nothing to receive" : `${desk.samplesToReceive} to receive from Store`}
            </Text>
          </View>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
        </Pressable>
      ) : null}
      {desk && desk.approvalsWaiting != null && !viewOnly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Approve assessments, ${desk.approvalsWaiting} waiting`}
          onPress={() => router.push("/quality-approvals")}
          className="mb-group min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="font-body-medium">Approve assessments</Text>
            <Text variant="caption">
              {desk.approvalsWaiting === 0 ? "Nothing waiting for you" : `${desk.approvalsWaiting} waiting for your approval`}
            </Text>
          </View>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
        </Pressable>
      ) : null}
      {desk ? (
        <View className="mb-item">
          <Choice
            label="Which list"
            value={tab}
            onChange={setTab}
            options={[
              { value: "waiting", label: `Waiting (${waiting.length})` },
              { value: "overdue", label: `Overdue (${overdue.length})` },
              { value: "assessed", label: "Assessed" },
            ]}
          />
        </View>
      ) : null}
      <Input
        accessibilityLabel="Search Quality Control"
        placeholder="Search supplier or batch"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading Quality Control" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[76px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(search, false)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Quality Control", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => `${row.kind}-${row.item.id}`}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(search, true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{empty.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {empty.detail}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            desk ? (
              <View className="mt-group">
                <Text variant="caption">
                  {tab === "assessed" && !words
                    ? "The 50 newest assessments are listed. Search to find an older one. "
                    : ""}
                  Tap a waiting delivery to assess it. Discretion prices and receipt notes are still done on the website.
                </Text>
                {url ? (
                  <Button
                    variant="tinted"
                    className="mt-item min-h-[48px]"
                    onPress={() =>
                      void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(
                        () => undefined,
                      )
                    }
                  >
                    Open Quality Control on the website
                  </Button>
                ) : null}
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item: row, index }) => {
            const shape = `min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === rows.length - 1 ? "rounded-b-card" : ""}`;
            if (row.kind === "waiting") {
              const item = row.item;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${viewOnly ? "Waiting" : "Assess"} ${item.supplier}, ${kg(item.kilograms)}, ${waitLabel(item)}`}
                  disabled={viewOnly}
                  onPress={() => router.push({ pathname: "/quality-assess", params: { id: item.id } })}
                  className={`${shape} active:bg-secondary`}
                >
                  <View className="flex-1">
                    <Text numberOfLines={2} className="font-body-medium">
                      {item.supplier}
                    </Text>
                    <Text variant="caption" numberOfLines={1} className="mt-inline">
                      {[item.coffeeType, item.batchNumber].filter(Boolean).join(", ")}
                    </Text>
                    <Text variant="caption" numberOfLines={1} className={item.overdue ? "font-body-semibold text-destructive" : ""}>
                      {item.daysWaiting === 0 ? waitLabel(item) : `${waitLabel(item)}, delivered ${shortDay(item.date)}`}
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text className="font-body-semibold">{kg(item.kilograms)}</Text>
                    <Text variant="caption">{item.bags} bags</Text>
                  </View>
                  {viewOnly ? null : (
                    <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
                  )}
                </Pressable>
              );
            }
            const item = row.item;
            return (
              <View
                accessible
                accessibilityLabel={`${item.supplier}, batch ${item.batchNumber}, ${item.status}`}
                className={shape}
              >
                <View className="flex-1">
                  <Text numberOfLines={2} className="font-body-medium">
                    {item.supplier}
                  </Text>
                  <Text variant="caption" numberOfLines={1} className="mt-inline">
                    {[item.coffeeType, item.batchNumber, item.kilograms === null ? null : kg(item.kilograms)]
                      .filter(Boolean)
                      .join(", ")}
                  </Text>
                  <Text variant="caption">{readings(item)}</Text>
                  <Text variant="caption" className={item.rejected ? "font-body-semibold text-destructive" : ""}>
                    {item.status}, {shortDay(item.assessedOn)}, by {item.assessedBy}
                  </Text>
                </View>
                <View className="items-end">
                  {item.pricePerKg === null ? (
                    <Text variant="caption">No price</Text>
                  ) : (
                    <>
                      <Text className="font-body-semibold">{ugx(item.pricePerKg)}</Text>
                      <Text variant="caption">per kg</Text>
                    </>
                  )}
                </View>
              </View>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
