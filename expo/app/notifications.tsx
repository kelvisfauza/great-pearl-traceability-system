import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { clearMyNotifications, getAnnouncementDesk, listMyNotifications, markNotificationsRead, type ListMyNotificationsOutput } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { setNoticeCount } from "@/lib/notice-count";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Notice = ListMyNotificationsOutput["notices"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; unread: number; notices: Notice[] };

/** A person's own system notifications, newest first; opening one marks it read. */
export default function NotificationsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Clearing everything removes it for good, so it is asked once more first.
  const [confirmClear, setConfirmClear] = useState(false);
  const ready = phase.kind === "ready";
  const router = useRouter();
  // Administrators and HR may write an announcement; a read that fails simply leaves the button out.
  const [canAnnounce, setCanAnnounce] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    getAnnouncementDesk()
      .then((desk) => live && setCanAnnounce(desk.canCreate))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ready]);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        const list = await listMyNotifications();
        setNoticeCount(list.unread);
        setState({ kind: "ready", ...list });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load your notifications", "Notifications") });
      }
    },
    [recheckSession],
  );

  useFocusEffect(
    useCallback(() => {
      if (ready) void load(false);
    }, [load, ready]),
  );
  useDoorbell("notifications_changed", () => {
    if (ready) void load(true);
  });

  if (!ready) return <Redirect href="/" />;

  // Shown as read at once; the saved state follows, and a save that fails says so and puts it back.
  const markRead = async (id: string | undefined) => {
    if (state.kind !== "ready") return;
    const before = state;
    const notices = state.notices.map((notice) => (!id || notice.id === id ? { ...notice, read: true } : notice));
    const unread = id ? Math.max(0, state.unread - (state.notices.find((notice) => notice.id === id)?.read === false ? 1 : 0)) : 0;
    setState({ kind: "ready", notices, unread });
    setNoticeCount(unread);
    setFailed(null);
    try {
      const answer = await markNotificationsRead(id ? { id } : {});
      setNoticeCount(answer.unread);
      setState((now) => (now.kind === "ready" ? { ...now, unread: answer.unread } : now));
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState(before);
      setNoticeCount(before.unread);
      setFailed("We could not mark that as read. Check your connection and try again.");
    }
  };

  // Removed from the screen at once; a removal that fails says so and puts them back.
  const clear = async (id: string | undefined) => {
    if (state.kind !== "ready") return;
    const before = state;
    const kept = id ? state.notices.filter((notice) => notice.id !== id) : [];
    const unreadLeft = kept.filter((notice) => !notice.read).length;
    setState({ kind: "ready", notices: kept, unread: id ? Math.min(state.unread, Math.max(unreadLeft, state.unread - (state.notices.find((notice) => notice.id === id)?.read === false ? 1 : 0))) : 0 });
    setConfirmClear(false);
    setOpen(null);
    setFailed(null);
    try {
      const answer = await clearMyNotifications(id ? { id } : {});
      setNoticeCount(answer.unread);
      // Clearing all may uncover older ones that were not on the screen: read the list again.
      if (!id) void load(true);
      else setState((now) => (now.kind === "ready" ? { ...now, unread: answer.unread } : now));
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState(before);
      setNoticeCount(before.unread);
      setFailed("We could not remove that. Check your connection and try again.");
    }
  };

  const notices = state.kind === "ready" ? state.notices : [];
  const unread = state.kind === "ready" ? state.unread : 0;
  const announce = canAnnounce ? (
    <Button variant="tinted" className="mb-item min-h-[48px]" onPress={() => router.push("/announcement-new")}>
      Create an announcement
    </Button>
  ) : null;
  const header =
    state.kind === "loading" ? (
      <View accessibilityLabel="Loading your notifications" className="gap-stack">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="min-h-[72px] rounded-card bg-muted" />
        ))}
      </View>
    ) : state.kind === "error" ? (
      <View className="rounded-card bg-card p-inset">
        <Text>{state.message}</Text>
        <Button className="mt-item" onPress={() => void load(false)}>
          Try again
        </Button>
      </View>
    ) : unread > 0 || failed || announce || notices.length > 0 ? (
      <View className="mb-item gap-stack">
        {announce}
        {failed ? (
          <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
            <Text>{failed}</Text>
          </View>
        ) : null}
        {unread > 0 ? (
          <View className="flex-row items-center gap-item">
            <Text className="flex-1 font-body-medium">{unread === 1 ? "1 not read yet" : `${unread} not read yet`}</Text>
            <Button variant="tinted" className="min-h-[44px]" onPress={() => void markRead(undefined)}>
              Mark all as read
            </Button>
          </View>
        ) : null}
        {notices.length > 0 && !confirmClear ? (
          <Button variant="ghost" className="min-h-[44px] self-end" onPress={() => setConfirmClear(true)}>
            Clear all notifications
          </Button>
        ) : null}
        {confirmClear ? (
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-medium">Remove all your notifications?</Text>
            <Text variant="caption" className="mt-inline">
              They are removed for good and cannot be brought back.
            </Text>
            <View className="mt-item flex-row gap-item">
              <Button variant="ghost" className="min-h-[48px] flex-1" onPress={() => setConfirmClear(false)}>
                Cancel
              </Button>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove all notifications"
                onPress={() => void clear(undefined)}
                className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-destructive px-4 active:opacity-80"
              >
                <Text className="font-body-semibold text-destructive-foreground">Remove all</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Notifications", headerBackTitle: "Home" }} />
      <FlatList
        data={notices}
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
              <Text className="font-body-semibold">No notifications yet</Text>
              <Text variant="caption" className="mt-inline">
                Announcements and notices from the system appear here, and on your screen as they arrive.
              </Text>
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={Gap}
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
          const shown = open === item.id;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.read ? "" : "Not read. "}${item.title}`}
              accessibilityState={{ expanded: shown }}
              onPress={() => {
                setOpen(shown ? null : item.id);
                if (!item.read) void markRead(item.id);
              }}
              className="min-h-[64px] rounded-card bg-card p-inset active:bg-secondary"
            >
              <View className="flex-row items-start gap-item">
                {!item.read ? <View accessibilityElementsHidden className="mt-[7px] h-[10px] w-[10px] rounded-full bg-primary" /> : null}
                <Text className={item.read ? "flex-1 font-body-medium" : "flex-1 font-body-semibold"}>{item.title}</Text>
                <Text variant="caption">{ugandaTime(item.createdAt)}</Text>
              </View>
              {item.message ? (
                <Text variant="caption" className="mt-inline" numberOfLines={shown ? undefined : 2}>
                  {item.message}
                </Text>
              ) : null}
              {item.urgent ? (
                <Text variant="caption" className="mt-inline font-body-semibold text-foreground">
                  Marked urgent
                </Text>
              ) : null}
              {shown ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove this notification: ${item.title}`}
                  onPress={() => void clear(item.id)}
                  className="mt-stack min-h-[44px] justify-center self-start active:opacity-70"
                >
                  <Text className="font-body-medium text-destructive">Remove</Text>
                </Pressable>
              ) : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
