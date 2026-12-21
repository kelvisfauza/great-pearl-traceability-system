import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CALLS_UNAVAILABLE, useCalls } from "@/components/calls/CallProvider";
import { Button } from "@/components/ui/Button";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getCallDesk, type GetCallDeskOutput } from "@/lib/api.gen";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Call = GetCallDeskOutput["calls"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; calls: Call[] };

export default function CallsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const calls = useCalls();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", calls: (await getCallDesk()).calls });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load your calls", "Calls") });
      }
    },
    [recheckSession],
  );

  // A call that just ended is in the list when its screen closes.
  const inCall = calls.inCall;
  useFocusEffect(
    useCallback(() => {
      if (ready && !inCall) void load(loaded.current);
    }, [inCall, load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const list = state.kind === "ready" ? state.calls : null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Calls", headerBackTitle: "Back" }} />
      <FlatList
        data={list ?? []}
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
        ListHeaderComponent={
          <View>
            {calls.available ? null : (
              <View className="mb-item rounded-card bg-card p-inset">
                <Text>{CALLS_UNAVAILABLE}</Text>
              </View>
            )}
            {state.kind === "loading" ? (
              <View accessibilityLabel="Loading calls" className="gap-stack">
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} className="min-h-[64px] rounded-card bg-muted" />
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
            {list && list.length > 0 ? (
              <Text variant="caption" className="mb-item">
                Tap a call to ring that colleague again.
              </Text>
            ) : null}
          </View>
        }
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          list ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">No calls yet</Text>
              <Text variant="caption" className="mt-inline">
                Calls you make and receive, here or on the website, are listed here.
              </Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${item.name}. ${item.outgoing ? "You called" : "Called you"}, ${item.state}`}
            onPress={() => calls.startCall({ userId: item.userId, name: item.name })}
            className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:opacity-70"
          >
            <View className="flex-1">
              <Text className={item.missed ? "font-body-semibold text-destructive" : "font-body-semibold"}>{item.name}</Text>
              <Text variant="caption">
                {item.outgoing ? "You called" : "Called you"}, {item.state}
              </Text>
            </View>
            <Text variant="caption">{chatTime(item.at)}</Text>
            <SymbolView {...symbolProps("phone.fill")} size={20} tintColor={colors.primary} />
          </Pressable>
        )}
      />
      <PinnedBar label="Call a colleague" onPress={() => router.push({ pathname: "/people", params: { mode: "call" } })} />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
