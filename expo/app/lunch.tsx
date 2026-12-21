import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getLunchDesk, type GetLunchDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetLunchDeskOutput };

export default function LunchScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getLunchDesk() });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load the lunch lists",
              "Lunch Allowances",
            ),
          });
      }
    },
    [recheckSession],
  );

  // Fresh each time the screen is returned to, so a list just made, released or rejected shows its new state.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(loaded.current);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const waiting = desk?.lists.filter((list) => list.waiting) ?? [];

  const header = (
    <View>
      <BrandBanner>
        <Text className="text-sm text-brand-gold">Lunch allowances</Text>
        <Text
          className="mt-inline font-display text-brand-cream"
          style={{ fontSize: 36, lineHeight: 44 }}
        >
          {desk ? `${waiting.length} waiting` : " "}
        </Text>
        <Text
          className="mt-stack text-sm text-brand-cream/80"
          style={{ maxWidth: 220 }}
        >
          {desk
            ? waiting.length > 0
              ? `${ugx(waiting.reduce((sum, list) => sum + list.total, 0))} for ${waiting.reduce((sum, list) => sum + list.people, 0)} people, not yet released.`
              : "Every lunch list has been dealt with."
            : "Loading…"}
        </Text>
      </BrandBanner>
      {desk?.canCreate ? (
        <Button
          className="mt-item min-h-[48px]"
          onPress={() => router.push("/lunch-new")}
        >
          New lunch list
        </Button>
      ) : null}
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading lunch lists"
          className="mt-item gap-item"
        >
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[84px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {desk ? (
        <Text className="mb-item mt-group font-body-semibold">Lunch lists</Text>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Lunch Allowances",
          headerBackTitle: "Back",
        }}
      />
      <FlatList
        data={desk?.lists ?? []}
        keyExtractor={(row) => row.id}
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
              <Text variant="caption">
                No lunch lists yet.{" "}
                {desk.canCreate
                  ? "Make the first one with New lunch list."
                  : "A list an Admin makes appears here for Finance to release."}
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          desk ? (
            <Text variant="caption" className="mt-group">
              An Admin's list counts as the Admin approval. A separate Finance
              person then releases the money, from Operations.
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
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Lunch list for ${dayLabel(item.date)}, ${item.people} people, ${item.state}`}
            onPress={() =>
              router.push({ pathname: "/lunch-list", params: { id: item.id } })
            }
            className="min-h-[72px] flex-row items-center gap-item rounded-card bg-card p-inset active:opacity-70"
          >
            <View className="flex-1">
              <Text className="font-body-semibold">{dayLabel(item.date)}</Text>
              <Text variant="caption" className="mt-inline">
                {item.people} {item.people === 1 ? "person" : "people"} ·{" "}
                {ugx(item.total)}
              </Text>
              <Text variant="caption">By {item.by}</Text>
            </View>
            <Text
              variant="caption"
              className={
                item.waiting ? "font-body-semibold text-foreground" : undefined
              }
            >
              {item.state}
            </Text>
            <SymbolView
              {...symbolProps("chevron.right")}
              size={16}
              tintColor={colors.mutedForeground}
            />
          </Pressable>
        )}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}
