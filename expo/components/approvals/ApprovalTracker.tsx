import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactElement, useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listMyApprovalTracker, type ListMyApprovalTrackerOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Tracked = ListMyApprovalTrackerOutput["items"][number];
type Step = Tracked["steps"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; items: Tracked[] };

const moving = (item: Tracked) => item.state === "waiting" || item.state === "checking";

/** The requests this person approved, and where each has reached since: second Admin, Finance, money released. */
export function ApprovalTracker({ tabs }: { tabs: ReactElement }) {
  const { retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", items: (await listMyApprovalTracker()).items });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the requests you approved", "The approval tracker") });
      }
    },
    [recheckSession],
  );

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  const marker = (step: Step) => {
    if (step.state === "done") {
      return (
        <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-primary">
          <SymbolView {...symbolProps("checkmark")} size={12} tintColor={colors.primaryForeground} />
        </View>
      );
    }
    if (step.state === "stopped") {
      return (
        <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-destructive">
          <SymbolView {...symbolProps("xmark")} size={12} tintColor={colors.destructiveForeground} />
        </View>
      );
    }
    if (step.state === "now") {
      return (
        <View className="h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-primary">
          <View className="h-[10px] w-[10px] rounded-full bg-primary" />
        </View>
      );
    }
    return <View className="h-[22px] w-[22px] rounded-full border-2 border-border" />;
  };

  const stages = (item: Tracked) => (
    <View className="mt-item" accessibilityLabel="Stages of this request">
      {item.steps.map((step, index) => {
        const last = index === item.steps.length - 1;
        const word = step.state === "done" ? "done" : step.state === "now" ? "in progress" : step.state === "stopped" ? "stopped here" : "not yet";
        return (
          <View key={step.label} className="flex-row gap-item" accessible accessibilityLabel={`${step.label}, ${word}`}>
            <View className="items-center">
              {marker(step)}
              {last ? null : <View className={`my-inline w-[2px] flex-1 rounded-full ${step.state === "done" ? "bg-primary" : "bg-border"}`} />}
            </View>
            <View className={`flex-1 ${last ? "" : "pb-item"}`}>
              <Text className={step.state === "now" ? "font-body-semibold" : step.state === "stopped" ? "font-body-semibold text-destructive" : step.state === "done" ? "" : "text-muted-foreground"}>
                {step.label}
              </Text>
              {step.state === "done" && step.note ? <Text variant="caption">{step.note}</Text> : null}
              {step.state === "done" && step.at ? <Text variant="caption">{ugandaTime(step.at)}</Text> : null}
              {step.state === "now" ? <Text variant="caption">It is here now</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );

  const items = state.kind === "ready" ? state.items : [];
  const header = (
    <View className="mb-item gap-item">
      {tabs}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the requests you approved" className="gap-stack">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
          ))}
        </View>
      ) : state.kind === "error" ? (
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
            <Text className="font-body-semibold">Nothing to track yet</Text>
            <Text variant="caption" className="mt-inline">
              A request you approve moves here, and shows where it has reached until the money is released.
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
      renderItem={({ item }) => {
        const open = opened[item.id] ?? moving(item);
        return (
          <View className="mb-item rounded-card bg-card p-inset">
            <View className="flex-row items-start gap-item">
              <View className="flex-1">
                <Text numberOfLines={2} className="font-body-medium">
                  {item.title}
                </Text>
                <Text variant="caption" numberOfLines={1} className="mt-inline">
                  {item.requestedBy}
                </Text>
              </View>
              {item.amount !== null ? (
                <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                  {ugx(item.amount)}
                </Text>
              ) : null}
            </View>
            <Text className={`mt-stack font-body-semibold ${item.state === "stopped" ? "text-destructive" : item.state === "paid" ? "text-primary" : ""}`}>{item.headline}</Text>
            {item.detail ? (
              <Text variant="caption" className="mt-inline">
                {item.detail}
              </Text>
            ) : null}
            <Text variant="caption" className="mt-inline">
              {item.myPart}
              {item.updatedAt ? `. Last change ${ugandaTime(item.updatedAt)}` : ""}
            </Text>
            {open ? stages(item) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpened((current) => ({ ...current, [item.id]: !open }))}
              className="mt-stack min-h-[44px] justify-center self-start active:opacity-70"
            >
              <Text className="font-body-medium text-primary">{open ? "Hide stages" : "Show stages"}</Text>
            </Pressable>
          </View>
        );
      }}
    />
  );
}
