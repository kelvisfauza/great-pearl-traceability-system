import { SymbolView } from "expo-symbols";
import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCalls } from "@/components/calls/CallProvider";
import { Avatar } from "@/components/chat/Avatar";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { clearChat, getChatInfo, muteChat, setChatBlock, type GetChatInfoOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; info: GetChatInfoOutput };

const VOICE = symbolProps("phone.fill");
const VIDEO = symbolProps("video.fill", { android: "videocam" });
const SEARCH = symbolProps("magnifyingglass");
const MEDIA = symbolProps("photo.on.rectangle");
const CLEAR = symbolProps("trash");
const NEXT = symbolProps("chevron.right");
const BLOCK = symbolProps("hand.raised");

/** A chat's details: who it is with and when they were last seen, calling, searching, its files, muting and clearing it. */
export default function ChatInfoScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const calls = useCalls();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  // The person about to be blocked, shown with what blocking does before it happens.
  const [blocking, setBlocking] = useState<{ userId: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return;
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", info: await getChatInfo({ id }) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "open this chat's details", "Messages") });
      }
    },
    [id, recheckSession],
  );
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(false);
    }, [load, ready]),
  );

  if (!ready || !id) return <Redirect href="/" />;
  const info = state.kind === "ready" ? state.info : null;
  const title = info?.title ?? (typeof params.title === "string" ? params.title : "Chat");
  const other = info?.otherUserId ?? null;
  const warn = (message: string) => toast.show({ message, symbol: "exclamationmark.triangle" });

  // The switch moves at once; a save that fails says so and puts it back.
  const mute = async (muted: boolean) => {
    if (!info) return;
    setState({ kind: "ready", info: { ...info, muted } });
    try {
      const result = await muteChat({ id, muted });
      if (!result.ok) throw new Error(result.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "ready", info: { ...info, muted: !muted } });
      warn("That was not saved. Check your connection and try again.");
    }
  };

  const clear = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      const result = await clearChat({ id });
      if (!result.ok) throw new Error(result.message);
      setConfirming(false);
      if (info) setState({ kind: "ready", info: { ...info, media: 0 } });
      toast.show({ message: "Chat cleared for you", symbol: "trash" });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      warn("The chat was not cleared. Check your connection and try again.");
    } finally {
      setClearing(false);
    }
  };

  const setBlocked = async (person: { userId: string; name: string }, blocked: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await setChatBlock({ userId: person.userId, blocked });
      if (!result.ok) throw new Error(result.message);
      setBlocking(null);
      toast.show({ message: blocked ? `${person.name} is blocked` : `${person.name} is unblocked`, symbol: "hand.raised" });
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      warn("That was not saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const voice = () => {
    if (other) return calls.startCall({ userId: other, name: title });
    if (info?.group && info.members.length > 0) calls.startGroupCall({ people: info.members, video: false, conversationId: id });
  };
  const video = () => {
    if (other) return calls.startCall({ userId: other, name: title, video: true });
    if (info?.group && info.members.length > 0) calls.startGroupCall({ people: info.members, video: true, conversationId: id });
  };
  const role = info ? [info.position, info.department].filter(Boolean).join(", ") : "";

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: info?.group ? "Group info" : "Contact info", headerBackTitle: "Chat" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { paddingTop: space.group, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
      >
        <View className="items-center">
          <Avatar name={title} photo={info?.photo ?? null} online={info?.online === true} size={112} />
          <Text accessibilityRole="header" variant="title" className="mt-inset text-center">
            {title}
          </Text>
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading chat details" className="mt-stack h-[18px] w-[160px] rounded-full bg-muted" />
          ) : info ? (
            <Text className={info.online ? "mt-inline text-center font-body-medium text-primary" : "mt-inline text-center text-muted-foreground"}>{info.status}</Text>
          ) : null}
          {role ? (
            <Text variant="caption" className="mt-inline text-center">
              {role}
            </Text>
          ) : null}
        </View>

        {state.kind === "error" ? (
          <View className="mt-group rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            <Button className="mt-item" onPress={() => void load(false)}>
              Try again
            </Button>
          </View>
        ) : (
          <>
            <View className="mt-group flex-row gap-item">
              <Action label="Voice" symbol={VOICE} disabled={!info} onPress={voice} />
              <Action label="Video" symbol={VIDEO} disabled={!info} onPress={video} />
              <Action label="Search" symbol={SEARCH} disabled={!info} onPress={() => router.push({ pathname: "/chat-search", params: { id, title } })} />
            </View>

            <View className="mt-group rounded-card bg-card px-inset">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Media, files and voice notes, ${info?.media ?? 0}`}
                disabled={!info}
                onPress={() => router.push({ pathname: "/chat-media", params: { id, title } })}
                className="min-h-[56px] flex-row items-center gap-item active:opacity-60"
              >
                <SymbolView {...MEDIA} size={22} tintColor={colors.primary} />
                <Text className="flex-1">Media, files and voice notes</Text>
                <Text variant="caption">{info ? (info.media >= 200 ? "200+" : String(info.media)) : ""}</Text>
                <SymbolView {...NEXT} size={14} tintColor={colors.mutedForeground} />
              </Pressable>
            </View>

            <View className="mt-item rounded-card bg-card px-inset py-stack">
              <View className="min-h-[44px] flex-row items-center gap-item">
                <View className="flex-1">
                  <Text>Mute this chat</Text>
                  <Text variant="caption">No sound or alert for new messages. Calls still ring.</Text>
                </View>
                <Switch accessibilityLabel="Mute this chat" value={info?.muted ?? false} disabled={!info} onValueChange={(value) => void mute(value)} trackColor={{ true: colors.primary }} />
              </View>
            </View>

            {info?.group ? (
              <View className="mt-group">
                <Text variant="caption" className="mb-stack font-body-semibold">
                  {info.members.length + 1} members
                </Text>
                <View className="rounded-card bg-card px-inset">
                  <Member name="You" detail="" photo={null} last={info.members.length === 0} />
                  {info.members.map((member, index) => (
                    <Member
                      key={member.userId}
                      name={member.name}
                      detail={member.blocked ? "Blocked" : member.position}
                      photo={member.photo}
                      last={index === info.members.length - 1}
                      action={member.blocked ? "Unblock" : "Block"}
                      onAction={() => (member.blocked ? void setBlocked(member, false) : setBlocking({ userId: member.userId, name: member.name }))}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {blocking ? (
              <View className="mt-group rounded-card bg-card p-inset">
                <Text className="font-body-semibold">Block {blocking.name}?</Text>
                <Text variant="caption" className="mt-inline">
                  Their messages leave your view in every chat, and you and they cannot call each other. They are not told, and you can unblock them here at any time.
                </Text>
                <View className="mt-item flex-row gap-item">
                  <Button variant="tinted" className="flex-1" disabled={saving} onPress={() => setBlocking(null)}>
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Block ${blocking.name}`}
                    accessibilityState={{ disabled: saving }}
                    disabled={saving}
                    onPress={() => void setBlocked(blocking, true)}
                    className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-4 py-3 active:opacity-80"
                  >
                    <Text className="font-body-semibold text-destructive-foreground">{saving ? "Blocking" : "Block"}</Text>
                  </Pressable>
                </View>
              </View>
            ) : other && info ? (
              <View className="mt-group rounded-card bg-card px-inset">
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => (info.blocked ? void setBlocked({ userId: other, name: title }, false) : setBlocking({ userId: other, name: title }))}
                  className="min-h-[56px] flex-row py-stack items-center gap-item active:opacity-60"
                >
                  <SymbolView {...BLOCK} size={22} tintColor={colors.destructive} />
                  <View className="flex-1">
                    <Text className="text-destructive">{info.blocked ? `Unblock ${title}` : `Block ${title}`}</Text>
                    {info.blocked ? <Text variant="caption">You blocked this person. Their messages are hidden from you.</Text> : null}
                  </View>
                </Pressable>
              </View>
            ) : null}

            <View className="mt-item rounded-card bg-card px-inset">
              {confirming ? (
                <View className="py-inset">
                  <Text className="font-body-semibold">Clear this chat?</Text>
                  <Text variant="caption" className="mt-inline">
                    Every message so far leaves your view on this app. {info?.group ? "The others in the group" : title} will still have them, and this cannot be undone.
                  </Text>
                  <View className="mt-item flex-row gap-item">
                    <Button variant="tinted" className="flex-1" disabled={clearing} onPress={() => setConfirming(false)}>
                      Cancel
                    </Button>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear chat for me"
                      accessibilityState={{ disabled: clearing }}
                      disabled={clearing}
                      onPress={() => void clear()}
                      className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-4 py-3 active:opacity-80"
                    >
                      <Text className="font-body-semibold text-destructive-foreground">{clearing ? "Clearing" : "Clear chat"}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable accessibilityRole="button" disabled={!info} onPress={() => setConfirming(true)} className="min-h-[56px] flex-row items-center gap-item active:opacity-60">
                  <SymbolView {...CLEAR} size={22} tintColor={colors.destructive} />
                  <Text className="flex-1 text-destructive">Clear chat</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Action({ label, symbol, disabled, onPress }: { label: string; symbol: ReturnType<typeof symbolProps>; disabled: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[72px] flex-1 items-center justify-center gap-inline rounded-card bg-card active:bg-secondary ${disabled ? "opacity-50" : ""}`}
    >
      <SymbolView {...symbol} size={24} tintColor={colors.primary} />
      <Text className="text-sm font-body-medium text-primary">{label}</Text>
    </Pressable>
  );
}

function Member({ name, detail, photo, last, action, onAction }: { name: string; detail: string; photo: string | null; last: boolean; action?: string; onAction?: () => void }): ReactNode {
  return (
    <View className={`min-h-[60px] flex-row items-center gap-item py-stack ${last ? "" : "border-b-hairline border-border"}`}>
      <Avatar name={name} photo={photo} size={40} />
      <View className="flex-1">
        <Text numberOfLines={1} className="font-body-medium">
          {name}
        </Text>
        {detail ? (
          <Text numberOfLines={1} variant="caption">
            {detail}
          </Text>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${action} ${name}`} onPress={onAction} className="min-h-[44px] min-w-[44px] items-center justify-center px-2 active:opacity-60">
          <Text className="text-sm font-body-semibold text-destructive">{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
