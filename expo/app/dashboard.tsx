import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { PriceBoard } from "@/components/ui/PriceBoard";
import { Text } from "@/components/ui/Text";
import { getDashboard, type GetDashboardOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { kg, monthLabel, shortDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { sampleDashboard, sampleDataOn, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Purchases = NonNullable<GetDashboardOutput["purchases"]>;
type Day = Purchases["days"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: GetDashboardOutput };
const tabular = { fontVariant: ["tabular-nums" as const] };
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

// "12% more than yesterday", or nothing when there is no earlier figure to compare against.
function change(percent: number | null, than: string): string | null {
  if (percent === null) return null;
  if (percent === 0) return `Same as ${than}`;
  return `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"} than ${than}`;
}

export default function DashboardScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  // Store screenshots only: made-up records, with nobody signed in.
  const sample = useSampleData();
  const ready = phase.kind === "ready" || sample;

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: sampleDataOn() ? sampleDashboard() : await getDashboard() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the dashboard", "the Dashboard") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;
  const figures = data?.purchases ?? null;
  // Today leads the screen, so the list below starts at yesterday.
  const earlier = figures ? figures.days.slice(1) : [];

  const header = (
    <View>
      {!sample ? (
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search or ask a question"
          onPress={() => router.push("/assistant")}
          className="mb-group min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset active:bg-secondary"
        >
          <SymbolView {...symbolProps("magnifyingglass")} size={20} tintColor={colors.mutedForeground} />
          <Text className="flex-1 text-muted-foreground">Search or ask a question</Text>
          <SymbolView {...symbolProps("sparkles")} size={18} tintColor={colors.primary} />
        </Pressable>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the dashboard" className="gap-item">
          <View className="min-h-[150px] rounded-card bg-muted" />
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[52px] rounded-card bg-muted" />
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
      {data?.buyingPrices ? (
        <View className="mb-group">
          <Text accessibilityRole="header" className="mb-stack font-body-semibold text-lg">
            Today's buying prices
          </Text>
          <PriceBoard prices={data.buyingPrices} />
        </View>
      ) : null}
      {data && !figures ? (
        <View className="rounded-card bg-card p-inset">
          <Text>Purchase figures are open to Store, Quality and Finance staff and administrators. Your account is not one of them.</Text>
        </View>
      ) : null}
      {figures ? (
        <View>
          <View accessible accessibilityLabel={`Bought today, ${kg(figures.today.kg)}`}>
            <Text variant="caption">Bought today, {shortDay(data?.day ?? "")}</Text>
            <Text className="mt-inline font-display text-foreground" adjustsFontSizeToFit numberOfLines={1} style={[tabular, { fontSize: 52, lineHeight: 62 }]}>
              {kg(figures.today.kg)}
            </Text>
            <Text className="mt-inline">
              {figures.today.deliveries === 0
                ? "No deliveries are saved for today yet."
                : `${count(figures.today.deliveries, "delivery", "deliveries")}, ${count(figures.today.bags, "bag", "bags")}`}
            </Text>
            {change(figures.changeOnYesterday, "yesterday") ? (
              <Text variant="caption" className="mt-inline">
                {change(figures.changeOnYesterday, "yesterday")}
              </Text>
            ) : null}
          </View>
          <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
            Earlier this week
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Dashboard", headerBackTitle: "Back" }} />
      <FlatList
        data={earlier}
        keyExtractor={(row) => row.day}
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
        ListFooterComponent={figures ? <MonthCard figures={figures} day={data?.day ?? ""} /> : undefined}
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item, index }) => <DayRow day={item} first={index === 0} last={index === earlier.length - 1} yesterday={index === 0} />}
      />
    </View>
  );
}

function DayRow({ day, first, last, yesterday }: { day: Day; first: boolean; last: boolean; yesterday: boolean }) {
  return (
    <View
      accessible
      className={`min-h-[52px] flex-row items-center gap-item bg-card px-inset py-item ${first ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
    >
      <Text className="flex-1">{yesterday ? "Yesterday" : shortDay(day.day)}</Text>
      <Text className={day.deliveries === 0 ? "text-muted-foreground" : "font-body-medium"} style={tabular}>
        {day.deliveries === 0 ? "No deliveries" : kg(day.kg)}
      </Text>
    </View>
  );
}

function MonthCard({ figures, day }: { figures: Purchases; day: string }) {
  const { thisMonth, lastMonth } = figures;
  const compared = change(figures.changeOnLastMonth, "all of last month");
  return (
    <View>
      <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
        {monthLabel(day)}
      </Text>
      <View accessible className="rounded-card bg-card p-inset">
        <Text className="font-display text-foreground" style={[tabular, { fontSize: 30, lineHeight: 38 }]}>
          {kg(thisMonth.kg)}
        </Text>
        <Text variant="caption" className="mt-inline">
          {count(thisMonth.bags, "bag", "bags")} in {count(thisMonth.batches, "batch", "batches")}
        </Text>
        <Text variant="caption" className="mt-stack">
          Last month: {kg(lastMonth.kg)} in {count(lastMonth.batches, "batch", "batches")}
          {compared ? `. So far ${compared.charAt(0).toLowerCase()}${compared.slice(1)}.` : "."}
        </Text>
      </View>
      <Text variant="caption" className="mt-group">
        Figures come from deliveries saved in Store. Charts, staff summaries and the administration tools are on the website.
      </Text>
    </View>
  );
}
