import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ApiError, listMyWithdrawals, type ListMyWithdrawalsOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { sampleDataOn, sampleWithdrawals, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Withdrawal = ListMyWithdrawalsOutput["withdrawals"][number];
type Step = Withdrawal["steps"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; items: Withdrawal[] };

const moving = (item: Withdrawal) => item.state !== "paid" && item.state !== "stopped";

// Where each of the person's own withdrawal requests stands: asked, Admin, Finance, paid.
export default function WithdrawalProgressScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const sample = useSampleData();
  const ready = phase.kind === "ready" || sample;

  const load = useCallback(async () => {
    try {
      const items = sampleDataOn() ? sampleWithdrawals().withdrawals : (await listMyWithdrawals()).withdrawals;
      setState({ kind: "ready", items });
    } catch (error) {
      // An account disabled or signed out elsewhere goes back through the sign-in checks.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return void recheckSession();
      setState({
        kind: "error",
        message:
          error instanceof BackendUnavailableError
            ? "Withdrawal progress is not available here."
            : "We could not load your withdrawals. Check your connection and try again.",
      });
    }
  }, [recheckSession]);

  // Read again each time the screen is returned to, so a request just approved shows its new stage.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load();
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const items = state.kind === "ready" ? state.items : [];
  const header =
    state.kind === "loading" ? (
      <View accessibilityLabel="Loading your withdrawals" className="gap-item">
        <View className="min-h-[220px] rounded-card bg-muted" />
        <View className="min-h-[88px] rounded-card bg-muted" />
      </View>
    ) : state.kind === "error" ? (
      <View className="rounded-card bg-card p-inset">
        <Text>{state.message}</Text>
        <Button
          className="mt-item"
          onPress={() => {
            setState({ kind: "loading" });
            void load();
          }}
        >
          Try again
        </Button>
      </View>
    ) : undefined;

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

  const stages = (item: Withdrawal) => (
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
              <Text
                className={
                  step.state === "now"
                    ? "font-body-semibold"
                    : step.state === "stopped"
                      ? "font-body-semibold text-destructive"
                      : step.state === "done"
                        ? ""
                        : "text-muted-foreground"
                }
              >
                {step.label}
              </Text>
              {step.state === "done" && (step.note || step.at) ? (
                <Text variant="caption">{step.note ?? ugandaTime(step.at ?? "")}</Text>
              ) : null}
              {step.state === "done" && step.note && step.at ? <Text variant="caption">{ugandaTime(step.at)}</Text> : null}
              {step.state === "now" ? <Text variant="caption">It is here now</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );

  const card = (item: Withdrawal) => {
    const open = opened[item.id] ?? moving(item);
    return (
      <View className="mb-item rounded-card bg-card p-inset">
        <View className="flex-row items-baseline gap-item">
          <Text className="flex-1 font-body-semibold text-lg" style={{ fontVariant: ["tabular-nums"] }}>
            {ugx(item.amount)}
          </Text>
          <Text variant="caption">{ugandaTime(item.requestedAt)}</Text>
        </View>
        <Text className={`mt-inline font-body-medium ${item.state === "stopped" ? "text-destructive" : ""}`}>{item.headline}</Text>
        {item.detail ? (
          <Text variant="caption" className="mt-inline">
            {item.detail}
          </Text>
        ) : null}
        {item.phone || item.reference ? (
          <Text variant="caption" className="mt-inline">
            {item.phone ? `To ${item.phone}` : `Reference ${item.reference}`}
          </Text>
        ) : null}
        {open ? stages(item) : null}
        {moving(item) ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpened((current) => ({ ...current, [item.id]: !open }))}
            className="mt-stack min-h-[44px] justify-center self-start active:opacity-70"
          >
            <Text className="font-body-medium text-primary">{open ? "Hide stages" : "Show stages"}</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "My withdrawals", headerBackTitle: "Back" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => card(item)}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.mutedForeground}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          state.kind === "ready" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>You have no withdrawal requests from the last two weeks.</Text>
              <Text variant="caption" className="mt-inline">
                When you ask for a withdrawal, each approval stage shows here until the money reaches you.
              </Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.push("/vault")}>
                Open my vault to withdraw
              </Button>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          items.length > 0 ? (
            <Text variant="caption" className="mt-stack">
              Pull down to refresh. Finished requests stay here for two weeks.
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
      />
    </View>
  );
}
