import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError, listLabSamples, type ListLabSamplesOutput } from "@/lib/api.gen";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Sample = ListLabSamplesOutput["samples"][number];
type Tab = "receive" | "lab";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; samples: Sample[] };

export default function LabSamplesScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("receive");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        const data = await listLabSamples();
        if (mine !== request.current) return;
        setState({ kind: "ready", samples: data.samples });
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
                ? "Lab samples are not available here."
                : "We could not load the samples. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  // Read on opening and again on returning, so a sample just received moves to the lab list.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void load(visited.current);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const all = state.kind === "ready" ? state.samples : [];
  const toReceive = all.filter((sample) => sample.toReceive);
  const inLab = all.filter((sample) => !sample.toReceive);
  const items = tab === "receive" ? toReceive : inLab;

  const header = (
    <View>
      {state.kind === "ready" ? (
        <>
          <View className="mb-group">
            <Text variant="caption">Samples to receive</Text>
            <Text
              accessibilityLabel={`Samples to receive ${toReceive.length}`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {toReceive.length} {toReceive.length === 1 ? "sample" : "samples"}
            </Text>
          </View>
          <View className="mb-item">
            <Choice
              label="Which samples"
              value={tab}
              onChange={setTab}
              options={[
                { value: "receive", label: `To receive (${toReceive.length})` },
                { value: "lab", label: `In the lab (${inLab.length})` },
              ]}
            />
          </View>
        </>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading samples" className="gap-stack">
          {[0, 1, 2, 3].map((i) => (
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
      <Stack.Screen options={{ headerShown: true, title: "Lab samples", headerBackTitle: "Quality" }} />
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
              <Text className="font-body-semibold">
                {tab === "receive" ? "Every sample has been received" : "No received sample is waiting"}
              </Text>
              <Text variant="caption" className="mt-inline">
                {tab === "receive"
                  ? "New sampling orders from Store appear here."
                  : "Samples you receive stay here until they are assessed."}
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          state.kind === "ready" ? (
            <Text variant="caption" className="mt-group">
              Tap a sample to receive it. Printing an order and marking a sample assessed are done on the website.
            </Text>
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
        renderItem={({ item, index }) => {
          const number = item.orderNumber ?? "Sampling order";
          const shape = `min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === items.length - 1 ? "rounded-b-card" : ""}`;
          const body = (
            <View className="flex-1">
              <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                {number}
              </Text>
              <Text numberOfLines={2} className="mt-inline">
                {item.supplier}
              </Text>
              <Text variant="caption" className="mt-inline">
                {item.sampleType}, to lab {ugandaTime(item.toLabAt)}, sampled by {item.sampledBy}
              </Text>
              {item.receivedAt ? (
                <Text variant="caption">
                  Received {item.receivedGrams === null ? "" : `${item.receivedGrams} g `}
                  {item.receivedBy ? `by ${item.receivedBy}, ` : ""}
                  {ugandaTime(item.receivedAt)}
                  {item.moisture === null ? "" : `, moisture ${item.moisture}%`}
                </Text>
              ) : null}
              {item.observation ? (
                <Text variant="caption" numberOfLines={2}>
                  {item.observation}
                </Text>
              ) : null}
            </View>
          );
          if (!item.toReceive)
            return (
              <View accessible accessibilityLabel={`${number}, ${item.supplier}, received in lab`} className={shape}>
                {body}
              </View>
            );
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Receive ${number}, ${item.supplier}`}
              onPress={() => router.push({ pathname: "/quality-sample-receive", params: { id: item.id } })}
              className={`${shape} active:bg-secondary`}
            >
              {body}
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}
