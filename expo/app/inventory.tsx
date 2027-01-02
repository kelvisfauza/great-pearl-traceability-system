import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, getInventoryStock, type GetInventoryStockOutput } from "@/lib/api.gen";
import { kg, shortDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { loadSaved } from "@/lib/offline/saved";
import { sampleDataOn, sampleInventory, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Batch = GetInventoryStockOutput["active"][number];
type Tab = "active" | "soldOut";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; stock: GetInventoryStockOutput; savedAt: string | null };

export default function InventoryScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("active");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  // Store screenshots only: made-up records, with nobody signed in.
  const sample = useSampleData();
  const ready = phase.kind === "ready" || sample;

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        // The unsearched stock is kept on the phone, and shown with its time when there is no connection.
        const answer = sampleDataOn()
          ? { data: sampleInventory(), savedAt: null }
          : text.trim()
            ? { data: await getInventoryStock({ search: text.trim() }), savedAt: null }
            : await loadSaved("inventory-stock", () => getInventoryStock({}));
        const stock = answer.data;
        // A slower answer to an earlier search never replaces a newer one.
        if (mine !== request.current) return;
        setState({ kind: "ready", stock, savedAt: answer.savedAt });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Inventory."
              : error instanceof BackendUnavailableError
                ? "Inventory is not available here."
                : "We could not load Inventory. Check your connection and try again.",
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

  // Read again on returning to the screen, so stock sold meanwhile is reflected.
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

  const stock = state.kind === "ready" ? state.stock : null;
  const summary = stock?.summary;
  const rows: Batch[] = stock ? (tab === "active" ? stock.active : stock.soldOut) : [];
  const words = search.trim();
  const empty = words
    ? { title: "Nothing matches that search", detail: "Try the batch code, the coffee type or a supplier's name." }
    : tab === "active"
      ? { title: "No coffee in stock", detail: "Batches appear here once deliveries are approved into stock." }
      : { title: "No batch has sold out yet", detail: "Batches with nothing left appear here." };

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      {summary ? (
        <View className="mb-group">
          <Text variant="caption">Coffee in stock</Text>
          <Text
            accessibilityLabel={`Coffee in stock ${kg(summary.availableKg)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {kg(summary.availableKg)}
          </Text>
          <Text variant="caption" className="mt-inline">
            Arabica {kg(summary.arabicaKg)}, Robusta {kg(summary.robustaKg)}
          </Text>
          <Text variant="caption">
            {Math.round(summary.remainingPercent)}% of what these batches received is still in store
          </Text>
        </View>
      ) : null}
      {summary ? (
        <View className="mb-item">
          <Choice
            label="Which batches"
            value={tab}
            onChange={setTab}
            options={[
              { value: "active", label: `In stock (${summary.activeBatches})` },
              { value: "soldOut", label: `Sold out (${summary.soldOutBatches})` },
            ]}
          />
        </View>
      ) : null}
      <Input
        accessibilityLabel="Search Inventory"
        placeholder="Search batch, coffee type or supplier"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading Inventory" className="gap-stack">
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
        <Stack.Screen options={{ headerShown: true, title: "Inventory", headerBackTitle: "Back" }} />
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
                void load(search, true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            stock ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{empty.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {empty.detail}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            stock ? (
              <View className="mt-group">
                <Text variant="caption">
                  {tab === "soldOut" ? "The 50 newest sold-out batches are listed. Search to find an older one. " : ""}
                  Tap a batch to see its deliveries and sales. Buying costs, stock values and printing are on the website.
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
                    Open Inventory on the website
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
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Batch ${item.batchCode}, ${item.coffeeType}, ${kg(item.remainingKg)} left`}
              onPress={() => router.push({ pathname: "/inventory-batch", params: { id: item.id } })}
              className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === rows.length - 1 ? "rounded-b-card" : ""}`}
            >
              <View className="flex-1">
                <Text numberOfLines={1} className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
                  {item.batchCode}
                </Text>
                <Text variant="caption" numberOfLines={1} className="mt-inline">
                  {item.coffeeType}, {shortDay(item.date)}, {item.status}
                </Text>
                <Text variant="caption" numberOfLines={1}>
                  Received {kg(item.receivedKg)}
                </Text>
              </View>
              <View className="items-end">
                <Text className="font-body-semibold">{kg(item.remainingKg)}</Text>
                <Text variant="caption">left</Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
            </Pressable>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
