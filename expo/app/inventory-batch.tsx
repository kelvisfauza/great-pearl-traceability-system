import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError, getInventoryBatch, type GetInventoryBatchOutput } from "@/lib/api.gen";
import { dayLabel, kg, shortDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Detail = GetInventoryBatchOutput;
type Line = { id: string; name: string; kilograms: number; date: string };
type Tab = "deliveries" | "sales";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; detail: Detail };

export default function InventoryBatchScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const [tab, setTab] = useState<Tab>("deliveries");
  const ready = phase.kind === "ready";

  const signedOut = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        void recheckSession();
        return true;
      }
      return false;
    },
    [recheckSession],
  );

  useEffect(() => {
    if (!ready || !id) return;
    let current = true;
    setState({ kind: "loading" });
    getInventoryBatch({ batchId: id })
      .then((detail) => {
        if (current) setState({ kind: "ready", detail });
      })
      .catch((error: unknown) => {
        if (!current || signedOut(error)) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Inventory."
              : error instanceof ApiError && error.status === 404
                ? "That batch was not found."
                : error instanceof BackendUnavailableError
                  ? "Inventory is not available here."
                  : "We could not open this batch. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [id, ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;
  if (!id) return <Redirect href="/inventory" />;

  const detail = state.kind === "ready" ? state.detail : null;
  const batch = detail?.batch;
  const lines: Line[] = !detail
    ? []
    : tab === "deliveries"
      ? detail.deliveries.map((row) => ({ id: row.id, name: row.supplier, kilograms: row.kilograms, date: row.date }))
      : detail.sales.map((row) => ({ id: row.id, name: row.customer ?? "Buyer not recorded", kilograms: row.kilograms, date: row.date }));
  const sold = detail ? detail.sales.reduce((sum, row) => sum + row.kilograms, 0) : 0;

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading batch" className="gap-stack">
          <View className="min-h-[140px] rounded-card bg-muted" />
          <View className="min-h-[48px] rounded-card bg-muted" />
          <View className="min-h-[200px] rounded-card bg-muted" />
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => setRound((n) => n + 1)}>
            Try again
          </Button>
        </View>
      ) : null}
      {batch && detail ? (
        <>
          <View className="mb-group">
            <Text variant="caption">
              {batch.coffeeType}, {dayLabel(batch.date)}, {batch.status}
            </Text>
            <Text
              accessibilityLabel={`${kg(batch.remainingKg)} left`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {kg(batch.remainingKg)} left
            </Text>
            <Text variant="caption" className="mt-inline">
              Received {kg(batch.receivedKg)}, taken out for sales {kg(sold)}
            </Text>
          </View>
          <View className="mb-item">
            <Choice
              label="Deliveries or sales"
              value={tab}
              onChange={setTab}
              options={[
                { value: "deliveries", label: `Deliveries (${detail.deliveries.length})` },
                { value: "sales", label: `Sales (${detail.sales.length})` },
              ]}
            />
          </View>
        </>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: batch?.batchCode ?? "Batch", headerBackTitle: "Inventory" }} />
      <FlatList
        data={lines}
        keyExtractor={(line) => line.id}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={header}
        ListEmptyComponent={
          detail ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                {tab === "deliveries" ? "No deliveries are linked to this batch" : "Nothing has been sold from this batch"}
              </Text>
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
          <View
            accessible
            accessibilityLabel={`${item.name}, ${kg(item.kilograms)}, ${shortDay(item.date)}`}
            className={`min-h-[56px] flex-row items-center gap-item bg-card px-inset py-stack ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === lines.length - 1 ? "rounded-b-card" : ""}`}
          >
            <View className="flex-1">
              <Text numberOfLines={2} className="font-body-medium">
                {item.name}
              </Text>
              <Text variant="caption">{shortDay(item.date)}</Text>
            </View>
            <Text className="font-body-semibold">{kg(item.kilograms)}</Text>
          </View>
        )}
      />
    </View>
  );
}
