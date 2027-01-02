import {
  Redirect,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OutboxCard } from "@/components/offline/OutboxCard";
import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getSalesDesk, type GetSalesDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg, monthLabel, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { loadSaved } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type Sale = GetSalesDeskOutput["sales"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetSalesDeskOutput; savedAt: string | null };
const tabular = { fontVariant: ["tabular-nums" as const] };
const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export default function SalesScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        // The unsearched desk is kept on the phone, and shown with its time when there is no connection.
        const answer = text.trim()
          ? { data: await getSalesDesk({ search: text.trim() }), savedAt: null }
          : await loadSaved("sales-desk", () => getSalesDesk({}));
        // A slower answer to an earlier search never replaces a newer one.
        if (mine === request.current) setState({ kind: "ready", desk: answer.data, savedAt: answer.savedAt });
      } catch (error) {
        if (mine !== request.current) return;
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(error, "load the sales", "Sales & Marketing"),
          });
      }
    },
    [recheckSession],
  );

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

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      // Returning from the sale form shows the sale just saved.
      if (ready && visited.current) void load(search, true);
      visited.current = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      <OutboxCard />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading sales" className="gap-item">
          <View className="min-h-[150px] rounded-card bg-muted" />
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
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
      {desk ? (
        <View>
          <View
            accessible
            accessibilityLabel={`Sold in ${monthLabel(desk.day)}, ${kg(desk.thisMonth.kg)}`}
          >
            <Text variant="caption">Sold in {monthLabel(desk.day)}</Text>
            <Text
              className="mt-inline font-display text-foreground"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[tabular, { fontSize: 52, lineHeight: 62 }]}
            >
              {kg(desk.thisMonth.kg)}
            </Text>
            <Text className="mt-inline" style={tabular}>
              {desk.thisMonth.sales === 0
                ? "No sales are saved for this month yet."
                : `${ugx(desk.thisMonth.value)} from ${count(desk.thisMonth.sales, "sale", "sales")}`}
            </Text>
            <Text variant="caption" className="mt-inline" style={tabular}>
              {desk.lastMonth.sales === 0
                ? "No sales were saved last month."
                : `Last month: ${kg(desk.lastMonth.kg)}, ${ugx(desk.lastMonth.value)}`}
            </Text>
          </View>
          <Button
            className="mt-group min-h-[52px]"
            onPress={() => router.push("/sales-record")}
          >
            Record a sale
          </Button>
          <Button
            variant="tinted"
            className="mt-item min-h-[48px]"
            onPress={() => router.push("/sales-customers")}
          >
            Customers
          </Button>
          <Text
            accessibilityRole="header"
            className="mb-stack mt-group font-body-semibold text-lg"
          >
            Sales
          </Text>
          <Input
            accessibilityLabel="Search sales"
            placeholder="Search customer, coffee or truck"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            className="mb-item"
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: "Sales & Marketing",
            headerBackTitle: "Back",
          }}
        />
        <FlatList
          data={desk?.sales ?? []}
          keyExtractor={(row) => row.id}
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
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text>
                  {search.trim()
                    ? "No sale matches that search. Try part of the customer's name or the truck number."
                    : "No sales are saved yet. Each saved sale appears here."}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            desk ? (
              <View className="mt-group">
                <Text variant="caption">
                  {desk.matching > desk.sales.length
                    ? `The newest ${desk.sales.length} of ${desk.matching.toLocaleString("en-US")} sales are listed. `
                    : ""}
                  Delivery notes, older sale dates, contracts and campaigns are
                  on the website.
                </Text>
                {url ? (
                  <Button
                    variant="tinted"
                    className="mt-item min-h-[48px]"
                    onPress={() =>
                      void WebBrowser.openBrowserAsync(url, {
                        toolbarColor: brand.emerald,
                        controlsColor: brand.gold,
                      }).catch(() => undefined)
                    }
                  >
                    Open Sales & Marketing on the website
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
          renderItem={({ item }) => (
            <SaleCard
              sale={item}
              onDocuments={() =>
                router.push({
                  pathname: "/documents",
                  params: { target: "sale", id: item.id },
                })
              }
            />
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function SaleCard({
  sale,
  onDocuments,
}: {
  sale: Sale;
  onDocuments: () => void;
}) {
  const transport = [
    sale.truck ? `Truck ${sale.truck}` : null,
    sale.driver ? `driver ${sale.driver}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <View className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">{sale.customer}</Text>
        <Text className="font-body-semibold" style={tabular}>
          {kg(sale.kg)}
        </Text>
      </View>
      <Text variant="caption" className="mt-inline">
        {dayLabel(sale.date)}, {sale.coffeeType}
        {sale.moisture ? `, moisture ${sale.moisture}%` : ""}
      </Text>
      <Text className="mt-stack" style={tabular}>
        {ugx(sale.total)} at {ugx(sale.unitPrice)} per kg
      </Text>
      {transport ? (
        <Text variant="caption" className="mt-inline">
          {transport}
        </Text>
      ) : null}
      <Button
        variant="tinted"
        accessibilityLabel={`Documents for the sale to ${sale.customer}`}
        className="mt-item min-h-[48px]"
        onPress={onDocuments}
      >
        {sale.hasGrn ? "Open the sale document" : "Attach the sale document"}
      </Button>
    </View>
  );
}
