import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getChatDesk, type GetChatDeskOutput } from "@/lib/api.gen";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Conversation = GetChatDeskOutput["conversations"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetChatDeskOutput };

export default function MessagesScreen() {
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
        setState({ kind: "ready", desk: await getChatDesk() });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load your messages", "Messages") });
      }
    },
    [recheckSession],
  );

  // Coming back from a conversation shows it as read and brings in anything new.
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void load(loaded.current);
      const timer = setInterval(() => void load(true), 20_000);
      return () => clearInterval(timer);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Messages", headerBackTitle: "Back" }} />
      <FlatList
        data={desk?.conversations ?? []}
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
          state.kind === "loading" ? (
            <View accessibilityLabel="Loading messages" className="gap-stack">
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} className="min-h-[68px] rounded-card bg-muted" />
              ))}
            </View>
          ) : state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load(false)}>
                Try again
              </Button>
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          desk ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">No conversations yet</Text>
              <Text variant="caption" className="mt-inline">
                Messages you send and receive, here or on the website, are listed here.
              </Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        renderItem={({ item }) => <Row conversation={item} onPress={() => router.push({ pathname: "/message-thread", params: { id: item.id, title: item.title } })} />}
      />
      <PinnedBar label="New message" onPress={() => router.push({ pathname: "/people", params: { mode: "message" } })} />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function Row({ conversation, onPress }: { conversation: Conversation; onPress: () => void }) {
  const unread = conversation.unread > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${conversation.title}${unread ? `, ${conversation.unread} unread` : ""}. ${conversation.preview}`}
      onPress={onPress}
      className="min-h-[68px] justify-center rounded-card bg-card px-inset py-item active:opacity-70"
    >
      <View className="flex-row items-baseline gap-stack">
        <Text numberOfLines={1} className="flex-1 font-body-semibold">
          {conversation.title}
          {conversation.group ? ` (${conversation.members})` : ""}
        </Text>
        {conversation.lastAt ? <Text variant="caption">{chatTime(conversation.lastAt)}</Text> : null}
      </View>
      <View className="mt-inline flex-row items-center gap-stack">
        <Text numberOfLines={1} variant="caption" className={unread ? "flex-1 font-body-semibold text-foreground" : "flex-1"}>
          {conversation.preview}
        </Text>
        {unread ? (
          <View className="min-w-[24px] items-center rounded-full bg-primary px-2 py-[2px]">
            <Text className="text-xs font-body-semibold text-primary-foreground">{conversation.unread > 99 ? "99+" : conversation.unread}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
