import { useHeaderHeight } from "expo-router/react-navigation";
import {
  Redirect,
  Stack,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, Platform, Pressable, RefreshControl, View, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CALLS_UNAVAILABLE, useCalls } from "@/components/calls/CallProvider";
import { Avatar } from "@/components/chat/Avatar";
import { IconButton } from "@/components/chat/IconButton";
import { Button } from "@/components/ui/Button";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useDoorbell } from "@/lib/doorbell";
import {
  getCallDesk,
  getChatDesk,
  type GetCallDeskOutput,
  type GetChatDeskOutput,
} from "@/lib/api.gen";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Conversation = GetChatDeskOutput["conversations"][number];
type Call = GetCallDeskOutput["calls"][number];
type Tab = "chats" | "calls";
type Loaded<T> =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; value: T };

/** Chats and calls in one place: the conversations, and the calls made and received. */
export default function MessagesScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const calls = useCalls();
  const [tab, setTab] = useState<Tab>(
    params.tab === "calls" ? "calls" : "chats",
  );
  const [chats, setChats] = useState<Loaded<GetChatDeskOutput>>({
    kind: "loading",
  });
  const [history, setHistory] = useState<Loaded<Call[]>>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef({ chats: false, calls: false });
  // On iPhone the title bar is see-through and the screen runs underneath it, up to the clock. The Chats and Calls
  // buttons are not a scrolling list, so nothing moves them down by itself: the screen measures how much of it sits
  // under the bar and leaves that much room. Where the screen already starts below the bar this is zero.
  const headerHeight = useHeaderHeight();
  const frame = useRef<ViewInstance>(null);
  const [underBar, setUnderBar] = useState(Platform.OS === "ios" ? headerHeight : 0);
  const measure = useCallback(() => {
    frame.current?.measureInWindow((_x, y) => setUnderBar(Math.max(0, Math.round(headerHeight - y))));
  }, [headerHeight]);
  const ready = phase.kind === "ready";

  const loadChats = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setChats({ kind: "loading" });
      try {
        setChats({ kind: "ready", value: await getChatDesk() });
        loaded.current.chats = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setChats({
            kind: "error",
            message: failureWords(error, "load your chats", "Messages"),
          });
      }
    },
    [recheckSession],
  );

  const loadCalls = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setHistory({ kind: "loading" });
      try {
        setHistory({ kind: "ready", value: (await getCallDesk()).calls });
        loaded.current.calls = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setHistory({
            kind: "error",
            message: failureWords(error, "load your calls", "Calls"),
          });
      }
    },
    [recheckSession],
  );

  // Coming back from a conversation or a call shows it as read and brings in anything new.
  const inCall = calls.inCall;
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (tab === "calls") {
        if (!inCall) void loadCalls(loaded.current.calls);
        return;
      }
      void loadChats(loaded.current.chats);
      const timer = setInterval(() => void loadChats(true), 20_000);
      return () => clearInterval(timer);
    }, [inCall, loadCalls, loadChats, ready, tab]),
  );
  // A new message moves its chat to the top at once; a finished call joins the list at once.
  const isFocused = useIsFocused();
  useDoorbell("messages_changed", () => {
    if (ready && isFocused && tab === "chats") void loadChats(true);
  });
  useDoorbell("call_sessions_changed", () => {
    if (ready && isFocused && tab === "calls" && !inCall) void loadCalls(true);
  });

  if (!ready) return <Redirect href="/" />;
  const state = tab === "chats" ? chats : history;
  const desk = chats.kind === "ready" ? chats.value : null;
  const callList = history.kind === "ready" ? history.value : null;
  const unread = desk?.unread ?? 0;
  const padding = {
    paddingTop: space.stack,
    paddingBottom: space.group,
    paddingLeft: insets.left + space.margin,
    paddingRight: insets.right + space.margin,
  };
  const refresh = (
    <RefreshControl
      refreshing={refreshing}
      tintColor={colors.primary}
      onRefresh={() => {
        setRefreshing(true);
        void (tab === "chats" ? loadChats(true) : loadCalls(true)).finally(() =>
          setRefreshing(false),
        );
      }}
    />
  );
  const waiting =
    state.kind === "loading" ? (
      <View
        accessibilityLabel={tab === "chats" ? "Loading chats" : "Loading calls"}
        className="gap-stack"
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} className="min-h-[68px] rounded-card bg-muted" />
        ))}
      </View>
    ) : state.kind === "error" ? (
      <View className="rounded-card bg-card p-inset">
        <Text>{state.message}</Text>
        <Button
          className="mt-item"
          onPress={() =>
            void (tab === "chats" ? loadChats(false) : loadCalls(false))
          }
        >
          Try again
        </Button>
      </View>
    ) : undefined;

  return (
    <View ref={frame} onLayout={measure} className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Messages",
          headerBackTitle: "Back",
        }}
      />
      <View
        accessibilityRole="tablist"
        className="flex-row gap-stack border-b-hairline border-border"
        style={{
          paddingTop: underBar + space.stack,
          paddingBottom: space.stack,
          paddingLeft: insets.left + space.margin,
          paddingRight: insets.right + space.margin,
        }}
      >
        <TabButton
          label={
            unread > 0 ? `Chats (${unread > 99 ? "99+" : unread})` : "Chats"
          }
          selected={tab === "chats"}
          onPress={() => setTab("chats")}
        />
        <TabButton
          label="Calls"
          selected={tab === "calls"}
          onPress={() => setTab("calls")}
        />
      </View>
      {tab === "chats" ? (
        <FlatList
          key="chats"
          data={desk?.conversations ?? []}
          keyExtractor={(row) => row.id}
          refreshControl={refresh}
          ListHeaderComponent={waiting}
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">No chats yet</Text>
                <Text variant="caption" className="mt-inline">
                  Start one with New chat below. Chats from the website show
                  here too.
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[readable, padding]}
          renderItem={({ item }) => (
            <ChatRow
              conversation={item}
              onPress={() =>
                router.push({
                  pathname: "/message-thread",
                  params: { id: item.id, title: item.title },
                })
              }
            />
          )}
        />
      ) : (
        <FlatList
          key="calls"
          data={callList ?? []}
          keyExtractor={(row) => row.id}
          refreshControl={refresh}
          ListHeaderComponent={
            <View>
              {calls.available ? null : (
                <View className="mb-item rounded-card bg-card p-inset">
                  <Text>{CALLS_UNAVAILABLE}</Text>
                </View>
              )}
              {waiting}
            </View>
          }
          ListEmptyComponent={
            callList ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">No calls yet</Text>
                <Text variant="caption" className="mt-inline">
                  Calls you make and receive, here or on the website, are listed
                  here.
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[readable, padding]}
          renderItem={({ item }) => (
            <View className="min-h-[68px] flex-row items-center gap-item border-b-hairline border-border py-stack">
              <Avatar name={item.name} />
              <View className="flex-1">
                <Text
                  className={
                    item.missed
                      ? "font-body-semibold text-destructive"
                      : "font-body-semibold"
                  }
                >
                  {item.name}
                </Text>
                <Text variant="caption">
                  {item.outgoing ? "You called" : "Called you"}, {item.state},{" "}
                  {chatTime(item.at)}
                </Text>
              </View>
              <IconButton
                symbol="voice"
                label={`Voice call ${item.name}`}
                onPress={() =>
                  calls.startCall({ userId: item.userId, name: item.name })
                }
              />
              <IconButton
                symbol="video"
                label={`Video call ${item.name}`}
                onPress={() =>
                  calls.startCall({
                    userId: item.userId,
                    name: item.name,
                    video: true,
                  })
                }
              />
            </View>
          )}
        />
      )}
      {tab === "chats" ? (
        <PinnedBar
          label="New chat"
          onPress={() =>
            router.push({ pathname: "/people", params: { mode: "message" } })
          }
        />
      ) : (
        <PinnedBar
          label="New call"
          onPress={() =>
            router.push({ pathname: "/people", params: { mode: "call" } })
          }
        />
      )}
    </View>
  );
}

function TabButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-[44px] flex-1 items-center justify-center rounded-full active:opacity-70 ${selected ? "bg-primary" : "bg-muted"}`}
    >
      <Text
        className={
          selected
            ? "font-body-semibold text-primary-foreground"
            : "font-body-semibold text-foreground"
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ChatRow({
  conversation,
  onPress,
}: {
  conversation: Conversation;
  onPress: () => void;
}) {
  const unread = conversation.unread > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${conversation.title}${conversation.online ? ", online" : ""}${unread ? `, ${conversation.unread} unread` : ""}. ${conversation.preview}`}
      onPress={onPress}
      className="min-h-[68px] flex-row items-center gap-item border-b-hairline border-border py-stack active:opacity-70"
    >
      <Avatar
        name={conversation.title}
        photo={conversation.photo ?? null}
        online={conversation.online === true}
      />
      <View className="flex-1">
        <View className="flex-row items-baseline gap-stack">
          <Text numberOfLines={1} className="flex-1 font-body-semibold">
            {conversation.title}
            {conversation.group ? ` (${conversation.members})` : ""}
          </Text>
          {conversation.lastAt ? (
            <Text
              variant="caption"
              className={unread ? "font-body-semibold text-primary" : ""}
            >
              {chatTime(conversation.lastAt)}
            </Text>
          ) : null}
        </View>
        <View className="mt-inline flex-row items-center gap-stack">
          <Text
            numberOfLines={1}
            variant="caption"
            className={
              unread ? "flex-1 font-body-semibold text-foreground" : "flex-1"
            }
          >
            {conversation.preview}
          </Text>
          {conversation.muted ? (
            <Text accessibilityLabel="Muted" variant="caption" className="text-xs">
              Muted
            </Text>
          ) : null}
          {unread ? (
            <View className="min-w-[24px] items-center rounded-full bg-primary px-2 py-[2px]">
              <Text className="text-xs font-body-semibold text-primary-foreground">
                {conversation.unread > 99 ? "99+" : conversation.unread}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
