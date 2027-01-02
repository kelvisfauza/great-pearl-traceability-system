import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OutboxCard } from "@/components/offline/OutboxCard";
import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToastClearance } from "@/components/ui/Toast";
import { ApiError, listStoreDeliveries, type ListStoreDeliveriesOutput } from "@/lib/api.gen";
import { dayLabel, kg } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { loadSaved } from "@/lib/offline/saved";
import { sampleDataOn, sampleStore, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Delivery = ListStoreDeliveriesOutput["deliveries"][number];
type Today = ListStoreDeliveriesOutput["today"];
type StoreState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; today: Today; items: Delivery[]; nextBefore: string | null; savedAt: string | null };

export default function StoreScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  useToastClearance(space.item + 52 + space.item);
  const colors = useThemeColors();
  const [store, setStore] = useState<StoreState>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);
  // Store screenshots only: made-up records, with nobody signed in.
  const sample = useSampleData();
  const ready = phase.kind === "ready" || sample;
  // A view-only sign-in sees the deliveries and none of the ways to add or send anything.
  const viewOnly = phase.kind === "ready" && phase.staff.viewOnly;

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setStore({ kind: "loading" });
      try {
        // The unsearched list is kept on the phone, and shown with its time when there is no connection.
        const answer = sampleDataOn()
          ? { data: sampleStore(), savedAt: null }
          : text.trim()
            ? { data: await listStoreDeliveries({ search: text.trim() }), savedAt: null }
            : await loadSaved("store-deliveries", () => listStoreDeliveries({}));
        const data = answer.data;
        // A slower answer to an earlier search never replaces a newer one.
        if (mine !== request.current) return;
        setStore({ kind: "ready", today: data.today, items: data.deliveries, nextBefore: answer.savedAt ? null : data.nextBefore, savedAt: answer.savedAt });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setStore({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Store."
              : error instanceof BackendUnavailableError
                ? "Store is not available here."
                : "We could not load the deliveries. Check your connection and try again.",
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

  // Read again on returning to the screen, so a delivery just recorded is in the list and the total.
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

  const loadMore = useCallback(async () => {
    if (store.kind !== "ready" || !store.nextBefore || loadingMore) return;
    const mine = request.current;
    setLoadingMore(true);
    try {
      const data = await listStoreDeliveries({
        before: store.nextBefore,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      if (mine !== request.current) return;
      setStore((current) =>
        current.kind === "ready"
          ? {
              ...current,
              items: [...current.items, ...data.deliveries.filter((d) => !current.items.some((i) => i.id === d.id))],
              nextBefore: data.nextBefore,
            }
          : current,
      );
    } catch {
      // The list already on screen stays; scrolling again retries.
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, search, store]);

  if (!ready) return <Redirect href="/" />;

  const items = store.kind === "ready" ? store.items : [];
  const header = (
    <View>
      {store.kind === "ready" ? <SavedNote at={store.savedAt} /> : null}
      {!viewOnly ? <OutboxCard /> : null}
      {store.kind === "ready" ? (
        <View className="mb-group">
          <Text variant="caption">{store.savedAt ? "Delivered that day" : "Delivered today"}</Text>
          <Text
            accessibilityLabel={`Delivered today ${kg(store.today.kilograms)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {kg(store.today.kilograms)}
          </Text>
          <Text variant="caption" className="mt-inline">
            {store.today.deliveries === 0
              ? "No deliveries recorded yet today"
              : `${store.today.deliveries} ${store.today.deliveries === 1 ? "delivery" : "deliveries"}, ${store.today.bags} bags`}
          </Text>
        </View>
      ) : null}
      {store.kind === "ready" && !viewOnly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dispatch and clearance"
          onPress={() => router.push("/dispatch")}
          className="mb-item min-h-[52px] justify-center rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <Text className="font-body-medium">Dispatch and clearance</Text>
          <Text variant="caption">Clearance forms, monitoring forms and dispatch reports</Text>
        </Pressable>
      ) : null}
      {store.kind === "ready" && !viewOnly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sampling orders"
          onPress={() => router.push("/sampling-orders")}
          className="mb-group min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset active:bg-secondary"
        >
          <Text className="flex-1 font-body-medium">Sampling orders</Text>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
        </Pressable>
      ) : null}
      <Input
        accessibilityLabel="Search deliveries"
        placeholder="Search supplier or batch"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {store.kind === "loading" ? (
        <View accessibilityLabel="Loading deliveries" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[76px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {store.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{store.message}</Text>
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
        <Stack.Screen options={{ headerShown: true, title: "Store", headerBackTitle: "Back" }} />
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          onEndReachedThreshold={0.4}
          onEndReached={() => void loadMore()}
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
            store.kind === "ready" ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">
                  {search.trim() ? "No delivery matches that search" : "No deliveries recorded yet"}
                </Text>
                <Text variant="caption" className="mt-inline">
                  {search.trim() ? "Try the supplier's name or the batch number." : "Deliveries appear here as Store records them."}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            store.kind === "ready" ? (
              <View className="mt-group">
                {loadingMore ? <ActivityIndicator color={colors.primary} /> : null}
                <Text variant="caption" className="mt-item">
                  Clearance forms are still recorded on the website.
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
                    Open Store on the website
                  </Button>
                ) : null}
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: store.kind === "ready" ? space.group : insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item, index }) => {
            const last = index === items.length - 1;
            return (
              <View
                accessible
                accessibilityLabel={`${item.supplier}, ${kg(item.kilograms)}, ${item.stage}`}
                className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
              >
                <View className="flex-1">
                  <Text numberOfLines={2} className="font-body-medium">
                    {item.supplier}
                  </Text>
                  <Text variant="caption" numberOfLines={1} className="mt-inline">
                    {[item.coffeeType, item.batchNumber].filter(Boolean).join(", ")}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {item.stage}, {dayLabel(item.date)}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body-semibold">{kg(item.kilograms)}</Text>
                  <Text variant="caption">{item.bags} bags</Text>
                </View>
              </View>
            );
          }}
        />
        {store.kind === "ready" && !viewOnly ? (
          <View
            className="border-t-hairline border-border bg-background"
            style={{
              paddingTop: space.item,
              paddingBottom: insets.bottom + space.item,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            }}
          >
            <View style={readable}>
              <Button className="min-h-[52px]" onPress={() => router.push("/store-new")}>
                Record a delivery
              </Button>
            </View>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
