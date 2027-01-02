import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


import { SavedNote } from "@/components/offline/SavedNote";
import { loadSaved } from "@/lib/offline/saved";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { useToastClearance } from "@/components/ui/Toast";
import { ApiError, listSamplingOrders, type ListSamplingOrdersOutput } from "@/lib/api.gen";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Order = ListSamplingOrdersOutput["orders"][number];
type View_ = "waiting" | "today" | "week";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; orders: Order[] };

const EMPTY: Record<View_, string> = {
  waiting: "Every sample has been worked on.",
  today: "No sampling orders today yet.",
  week: "No sampling orders in the last 7 days.",
};

export default function SamplingOrdersScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  useToastClearance(space.item + 52 + space.item);
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [view, setView] = useState<View_>("waiting");
  const [refreshing, setRefreshing] = useState(false);
  // Set when what is shown is the copy this phone saved, because nothing answered.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        const answer = await loadSaved("sampling-orders", listSamplingOrders);
        setSavedAt(answer.savedAt);
        const data = answer.data;
        setState({ kind: "ready", orders: data.orders });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Store."
              : error instanceof BackendUnavailableError
                ? "Sampling orders are not available here."
                : "We could not load the sampling orders. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  // Read again on returning, so an order just created is in the list.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(true);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const all = state.kind === "ready" ? state.orders : [];
  const lists: Record<View_, Order[]> = {
    waiting: all.filter((order) => order.waiting),
    today: all.filter((order) => order.today),
    week: all,
  };
  const items = lists[view];

  const header = (
    <View className="mb-item">
      {state.kind === "ready" ? <SavedNote at={savedAt} /> : null}
      {state.kind === "ready" ? (
        <Choice
          label="Which sampling orders"
          value={view}
          onChange={setView}
          options={[
            { value: "waiting", label: `Waiting (${lists.waiting.length})` },
            { value: "today", label: `Today (${lists.today.length})` },
            { value: "week", label: `7 days (${lists.week.length})` },
          ]}
        />
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading sampling orders" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[76px] rounded-card bg-muted" />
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
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Sampling orders", headerBackTitle: "Store" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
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
          state.kind === "ready" ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{EMPTY[view]}</Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          state.kind === "ready" ? (
            <Text variant="caption" className="mt-group">
              Printing an order with its QR code is done on the website. The lab receives samples from Quality Control.
            </Text>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: state.kind === "ready" ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderItem={({ item, index }) => {
          const last = index === items.length - 1;
          const number = item.orderNumber ?? "Sampling order";
          return (
            <View
              accessible
              accessibilityLabel={`${number}, ${item.supplier}, ${item.status}`}
              className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
            >
              <View className="flex-1">
                <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                  {number}
                </Text>
                <Text numberOfLines={2} className="mt-inline">
                  {item.supplier}
                </Text>
                <Text variant="caption" numberOfLines={1} className="mt-inline">
                  {item.sampleType}, to lab {ugandaTime(item.toLabAt)}
                </Text>
                {item.batchNumber ? (
                  <Text variant="caption" numberOfLines={1}>
                    Batch {item.batchNumber}
                  </Text>
                ) : null}
              </View>
              <Text variant="caption" className={item.waiting ? "font-body-semibold text-foreground" : ""}>
                {item.status}
              </Text>
            </View>
          );
        }}
      />
      {state.kind === "ready" ? (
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
            <Button className="min-h-[52px]" onPress={() => router.push("/sampling-order-new")}>
              New sampling order
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
