import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getTradeDesk, type GetTradeDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type Day = GetTradeDeskOutput["history"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetTradeDeskOutput };
const perKg = (price: number | null) => (price === null ? "Not saved" : `${ugx(price)} per kg`);
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function TradeScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getTradeDesk() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the prices", "Trade") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading prices" className="gap-item">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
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
      {desk ? (
        <View className="gap-item">
          <Button className="min-h-[52px]" onPress={() => router.push("/trade-prices")}>
            Set buying prices
          </Button>
          <Text variant="caption">{desk.updatedAt ? `Prices last saved ${ugandaTime(desk.updatedAt)}` : "No reference prices are saved yet."}</Text>
          {desk.buying.map((row) => (
            <View key={row.coffee} accessible accessibilityLabel={`${row.coffee} buying price ${perKg(row.price)}`} className="rounded-card bg-card p-inset">
              <Text variant="caption">{row.coffee} buying price</Text>
              <Text className="mt-inline font-display text-foreground" style={{ fontSize: 30, lineHeight: 38 }}>
                {perKg(row.price)}
              </Text>
              <Text variant="caption" className="mt-inline" style={tabular}>
                {[
                  row.outturn === null ? null : `Outturn ${row.outturn}%`,
                  row.moisture === null ? null : `Moisture ${row.moisture}%`,
                  row.foreignMatter === null ? null : `Foreign matter ${row.foreignMatter}%`,
                ]
                  .filter(Boolean)
                  .join(", ") || "No quality basis saved"}
              </Text>
            </View>
          ))}
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">International market</Text>
            <Row label="ICE Arabica (US cents per lb)" value={desk.iceArabica === null ? "Not saved" : String(desk.iceArabica)} />
            <Row label="Robusta (US dollars per tonne)" value={desk.robustaInternational === null ? "Not saved" : desk.robustaInternational.toLocaleString("en-US")} />
            <Row label="Exchange rate (UGX per US dollar)" value={desk.exchangeRate === null ? "Not saved" : desk.exchangeRate.toLocaleString("en-US")} />
          </View>
          {desk.localPrices.length > 0 ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">Local prices per kg</Text>
              {desk.localPrices.map((row) => (
                <Row key={row.label} label={row.label} value={ugx(row.price)} />
              ))}
            </View>
          ) : null}
          <Text className="mt-stack font-body-semibold">Daily buying prices</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Trade", headerBackTitle: "Back" }} />
      <FlatList
        data={desk?.history ?? []}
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
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          desk ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">No daily prices are recorded yet. Each day's saved prices appear here.</Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          desk ? (
            <View className="mt-group">
              <Text variant="caption">The newest 30 days are listed. The calculators, market reports and bookings are on the website.</Text>
              {url ? (
                <Button
                  variant="tinted"
                  className="mt-item min-h-[48px]"
                  onPress={() => void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(() => undefined)}
                >
                  Open Trade on the website
                </Button>
              ) : null}
            </View>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item }) => <DayCard day={item} />}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-stack flex-row items-start gap-item">
      <Text variant="caption" className="flex-1">
        {label}
      </Text>
      <Text style={tabular}>{value}</Text>
    </View>
  );
}

function DayCard({ day }: { day: Day }) {
  return (
    <View accessible className="rounded-card bg-card p-inset">
      <Text className="font-body-semibold">{dayLabel(day.day)}</Text>
      <Row label="Arabica" value={day.arabica === null ? "Not saved" : ugx(day.arabica)} />
      <Row label="Robusta" value={day.robusta === null ? "Not saved" : ugx(day.robusta)} />
      {day.sorted !== null ? <Row label="Sorted" value={ugx(day.sorted)} /> : null}
      {day.recordedBy ? (
        <Text variant="caption" className="mt-stack">
          Recorded by {day.recordedBy}
        </Text>
      ) : null}
    </View>
  );
}
