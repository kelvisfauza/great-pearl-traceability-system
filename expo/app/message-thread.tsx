import { Image } from "expo-image";
import * as Linking from "expo-linking";
import {
  Redirect,
  Stack,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCalls } from "@/components/calls/CallProvider";
import { Avatar } from "@/components/chat/Avatar";
import { IconButton } from "@/components/chat/IconButton";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useDoorbell } from "@/lib/doorbell";
import {
  getChatAttachment,
  getChatThread,
  sendChatAttachment,
  sendChatMessage,
  startChatAttachment,
  type GetChatThreadOutput,
} from "@/lib/api.gen";
import { pickDocument, pickPhoto, type PickResult } from "@/lib/attach";
import { fileSize, uploadFile } from "@/lib/attach-types";
import { chatTime } from "@/lib/call-signal";
import { EMOJI } from "@/lib/emoji";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Message = GetChatThreadOutput["messages"][number] & { sending?: boolean };
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; thread: GetChatThreadOutput };

// Links to opened photos last an hour; they are kept while the app is open so a photo is asked for once.
const links = new Map<string, string>();
async function attachmentLink(messageId: string): Promise<string | null> {
  const known = links.get(messageId);
  if (known) return known;
  const { url } = await getChatAttachment({ messageId });
  if (url) links.set(messageId, url);
  return url;
}

export default function MessageThreadScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const calls = useCalls();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"none" | "emoji" | "attach">("none");
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return;
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", thread: await getChatThread({ id }) });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(error, "open this chat", "Messages"),
          });
      }
    },
    [id, recheckSession],
  );

  // New messages, and whether the other person is online, are looked for while the chat is open.
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void load(loaded.current);
      const timer = setInterval(() => void load(true), 6000);
      return () => clearInterval(timer);
    }, [load, ready]),
  );
  // A message arriving, or one of yours being read, shows at once instead of at the next look.
  const isFocused = useIsFocused();
  useDoorbell("messages_changed", () => {
    if (ready && isFocused) void load(true);
  });

  const thread = state.kind === "ready" ? state.thread : null;
  // Newest first, for a list that grows upward from the message box.
  const rows = useMemo(
    () => [...(thread?.messages ?? []), ...sending].reverse(),
    [thread, sending],
  );
  const warn = useCallback(
    (message: string) =>
      toast.show({ message, symbol: "exclamationmark.triangle" }),
    [toast],
  );

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy || !id) return;
    // The message shows at once and is confirmed when the server has saved it.
    const pending: Message = {
      id: `sending-${Date.now()}`,
      mine: true,
      sender: "",
      text,
      note: false,
      at: new Date().toISOString(),
      read: false,
      sending: true,
    };
    setSending((list) => [...list, pending]);
    setDraft("");
    setBusy(true);
    try {
      const result = await sendChatMessage({ id, text });
      if (!result.ok) throw new Error(result.message);
      // The saved message takes its place straight away; the full refresh follows without being waited for.
      const sent = result.sent;
      if (sent) setState((now) => (now.kind === "ready" && !now.thread.messages.some((message) => message.id === sent.id) ? { kind: "ready", thread: { ...now.thread, messages: [...now.thread.messages, sent] } } : now));
      void load(true);
    } catch (error) {
      setDraft(text);
      if (signedOut(error)) return void recheckSession();
      warn(
        error instanceof Error && !("status" in error)
          ? error.message
          : "The message was not sent. Check your connection and try again.",
      );
    } finally {
      setSending((list) => list.filter((entry) => entry.id !== pending.id));
      setBusy(false);
    }
  }, [busy, draft, id, load, recheckSession, warn]);

  const attach = useCallback(
    async (pick: () => Promise<PickResult>, what: string) => {
      setPanel("none");
      if (busy || !id) return;
      const chosen = await pick().catch((): PickResult => ({ kind: "failed" }));
      if (chosen.kind === "cancelled") return;
      if (chosen.kind === "unavailable")
        return warn(
          `Sending a ${what} needs the newest version of the app. Update the app and try again.`,
        );
      if (chosen.kind === "failed" || chosen.kind === "denied")
        return warn(`We could not read that ${what}. Choose it again.`);
      const file = chosen.file;
      const image = file.mime.startsWith("image/");
      const pending: Message = {
        id: `sending-${Date.now()}`,
        mine: true,
        sender: "",
        text: `Sending ${file.name}`,
        note: false,
        at: new Date().toISOString(),
        read: false,
        sending: true,
      };
      setSending((list) => [...list, pending]);
      setBusy(true);
      try {
        const details = {
          id,
          name: file.name,
          mime: file.mime,
          bytes: file.bytes,
        };
        const started = await startChatAttachment(details);
        if (!started.ok || !started.uploadUrl || !started.path)
          throw new Error(started.message);
        if (!(await uploadFile(started.uploadUrl, file)))
          throw new Error(
            `The ${image ? "photo" : "file"} did not upload. Check your connection and try again.`,
          );
        const result = await sendChatAttachment({
          ...details,
          path: started.path,
        });
        if (!result.ok) throw new Error(result.message);
        await load(true);
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        warn(
          error instanceof Error && !("status" in error)
            ? error.message
            : `The ${what} was not sent. Check your connection and try again.`,
        );
      } finally {
        setSending((list) => list.filter((entry) => entry.id !== pending.id));
        setBusy(false);
      }
    },
    [busy, id, load, recheckSession, warn],
  );

  const open = useCallback(
    async (messageId: string) => {
      try {
        const url = await attachmentLink(messageId);
        if (!url) return warn("This attachment is no longer available.");
        await Linking.openURL(url);
      } catch {
        warn(
          "We could not open this attachment. Check your connection and try again.",
        );
      }
    },
    [warn],
  );

  if (!ready || !id) return <Redirect href="/" />;
  const title =
    thread?.title ?? (typeof params.title === "string" ? params.title : "Chat");
  const other = thread?.otherUserId ?? null;
  const members = thread?.members ?? [];
  const group = thread?.group ?? false;
  const edge = {
    paddingLeft: insets.left + space.stack,
    paddingRight: insets.right + space.stack,
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: false }} />
        <View
          className="flex-row items-center border-b-hairline border-border bg-card"
          style={[
            edge,
            {
              paddingTop: insets.top + space.inline,
              paddingBottom: space.inline,
            },
          ]}
        >
          <IconButton
            symbol="back"
            label="Back to chats"
            onPress={() => router.back()}
          />
          <Avatar
            name={title}
            photo={thread?.photo ?? null}
            online={thread?.online === true}
            size={40}
          />
          <View className="ml-stack flex-1">
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              className="font-body-semibold"
            >
              {title}
            </Text>
            {thread?.status ? (
              <Text
                numberOfLines={1}
                variant="caption"
                className={thread.online ? "text-xs text-primary" : "text-xs"}
              >
                {thread.status}
              </Text>
            ) : null}
          </View>
          {other ? (
            <>
              <IconButton
                symbol="voice"
                label={`Voice call ${title}`}
                onPress={() => calls.startCall({ userId: other, name: title })}
              />
              <IconButton
                symbol="video"
                label={`Video call ${title}`}
                onPress={() =>
                  calls.startCall({ userId: other, name: title, video: true })
                }
              />
              <IconButton
                symbol="group"
                label="Group call"
                onPress={() =>
                  router.push({
                    pathname: "/people",
                    params: { mode: "group", with: other },
                  })
                }
              />
            </>
          ) : group && members.length > 0 ? (
            <>
              <IconButton
                symbol="voice"
                label="Group voice call"
                onPress={() =>
                  calls.startGroupCall({
                    people: members,
                    video: false,
                    conversationId: id,
                  })
                }
              />
              <IconButton
                symbol="video"
                label="Group video call"
                onPress={() =>
                  calls.startGroupCall({
                    people: members,
                    video: true,
                    conversationId: id,
                  })
                }
              />
            </>
          ) : null}
        </View>
        <FlatList
          inverted
          data={rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={Gap}
          ListFooterComponent={
            thread?.older ? (
              <Text variant="caption" className="mb-item text-center">
                Older messages are on the website.
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            state.kind === "loading" ? (
              <View
                accessibilityLabel="Loading chat"
                className="items-center py-group"
              >
                <ActivityIndicator />
              </View>
            ) : state.kind === "error" ? (
              <View className="rounded-card bg-card p-inset">
                <Text>{state.message}</Text>
                <Button className="mt-item" onPress={() => void load(false)}>
                  Try again
                </Button>
              </View>
            ) : (
              <Text variant="caption" className="py-group text-center">
                No messages yet. Write the first one below.
              </Text>
            )
          }
          contentContainerStyle={[
            readable,
            {
              paddingVertical: space.item,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => (
            <Bubble message={item} group={group} onOpen={open} />
          )}
        />
        <View
          className="border-t-hairline border-border bg-card"
          style={[
            edge,
            {
              paddingTop: space.inline,
              paddingBottom:
                (panel === "none" ? insets.bottom : 0) + space.inline,
            },
          ]}
        >
          {panel === "attach" ? (
            <View className="mb-stack flex-row gap-stack" style={readable}>
              <Button
                variant="tinted"
                className="min-h-[44px] flex-1"
                onPress={() => void attach(pickPhoto, "photo")}
              >
                Photo
              </Button>
              <Button
                variant="tinted"
                className="min-h-[44px] flex-1"
                onPress={() => void attach(pickDocument, "document")}
              >
                Document
              </Button>
            </View>
          ) : null}
          <View className="flex-row items-end" style={readable}>
            <IconButton
              symbol={panel === "emoji" ? "keyboard" : "emoji"}
              label={panel === "emoji" ? "Hide emoji" : "Emoji"}
              onPress={() => {
                if (panel !== "emoji") Keyboard.dismiss();
                setPanel(panel === "emoji" ? "none" : "emoji");
              }}
            />
            <IconButton
              symbol="attach"
              label="Attach a photo or document"
              disabled={busy}
              onPress={() => setPanel(panel === "attach" ? "none" : "attach")}
            />
            <Input
              accessibilityLabel="Message"
              placeholder="Type a message"
              value={draft}
              onChangeText={setDraft}
              onFocus={() => setPanel("none")}
              multiline
              rows={1}
              maxLength={2000}
              className="mx-inline max-h-[120px] flex-1 rounded-[22px]"
            />
            <IconButton
              symbol="send"
              label="Send message"
              filled
              disabled={!draft.trim() || busy}
              onPress={() => void send()}
            />
          </View>
          {panel === "emoji" ? (
            <FlatList
              accessibilityLabel="Emoji"
              data={EMOJI}
              numColumns={8}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              style={{ height: 232, marginTop: space.inline }}
              contentContainerStyle={{
                paddingBottom: insets.bottom + space.stack,
              }}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${item}`}
                  onPress={() =>
                    setDraft((text) =>
                      text.length + item.length > 2000 ? text : text + item,
                    )
                  }
                  className="min-h-[44px] flex-1 items-center justify-center active:opacity-60"
                >
                  <Text style={{ fontSize: 26, lineHeight: 34 }}>{item}</Text>
                </Pressable>
              )}
            />
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[6px]" />;
}

const SENT = symbolProps("checkmark", { android: "done" });
const READ = symbolProps("checkmark.circle.fill", { android: "done_all" });

function Bubble({
  message,
  group,
  onOpen,
}: {
  message: Message;
  group: boolean;
  onOpen: (messageId: string) => Promise<unknown>;
}) {
  const colors = useThemeColors();
  if (message.note) {
    return (
      <View className="items-center py-inline">
        <View className="rounded-full bg-muted px-3 py-1">
          <Text variant="caption" className="text-xs">
            {message.text}, {chatTime(message.at)}
          </Text>
        </View>
      </View>
    );
  }
  const mine = message.mine;
  const ink = mine ? "text-primary-foreground" : "text-foreground";
  const attachment = message.attachment ?? null;
  return (
    <View className={mine ? "items-end" : "items-start"}>
      <View
        className={`max-w-[84%] rounded-card px-3 py-2 ${mine ? "rounded-br-[4px] bg-primary" : "rounded-bl-[4px] bg-card"}`}
      >
        {group && !mine ? (
          <Text className="mb-inline text-xs font-body-semibold text-primary">
            {message.sender}
          </Text>
        ) : null}
        {attachment?.image ? (
          <Photo
            messageId={message.id}
            name={attachment.name}
            onOpen={onOpen}
          />
        ) : attachment ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${attachment.name}`}
            onPress={() => void onOpen(message.id)}
            className="min-h-[44px] flex-row items-center gap-stack active:opacity-70"
          >
            <SymbolView
              {...symbolProps("doc.text")}
              size={26}
              tintColor={mine ? colors.primaryForeground : colors.primary}
            />
            <View className="shrink">
              <Text className={`font-body-semibold ${ink}`}>
                {attachment.name}
              </Text>
              <Text className={`text-xs ${ink} opacity-80`}>
                {[fileSize(attachment.size), "Tap to open"]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            </View>
          </Pressable>
        ) : (
          <Text className={ink}>{message.text}</Text>
        )}
        <View className="mt-[2px] flex-row items-center justify-end gap-[4px]">
          <Text className={`text-[11px] ${ink} opacity-70`}>
            {message.sending ? "Sending" : chatTime(message.at)}
          </Text>
          {mine && !message.sending ? (
            <View accessibilityLabel={message.read ? "Read" : "Sent"}>
              <SymbolView
                {...(message.read ? READ : SENT)}
                size={14}
                tintColor={colors.primaryForeground}
              />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Photo({
  messageId,
  name,
  onOpen,
}: {
  messageId: string;
  name: string;
  onOpen: (messageId: string) => Promise<unknown>;
}) {
  const [url, setUrl] = useState<string | null>(links.get(messageId) ?? null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (url) return;
    let stopped = false;
    attachmentLink(messageId)
      .then((found) => !stopped && (found ? setUrl(found) : setMissing(true)))
      .catch(() => !stopped && setMissing(true));
    return () => {
      stopped = true;
    };
  }, [messageId, url]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Photo ${name}. Open`}
      disabled={!url}
      onPress={() => void onOpen(messageId)}
      className="overflow-hidden rounded-[10px] bg-muted active:opacity-80"
      style={{ width: 220, height: 220 }}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          contentFit="cover"
          style={{ width: 220, height: 220 }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          {missing ? (
            <Text variant="caption">Photo not available</Text>
          ) : (
            <ActivityIndicator />
          )}
        </View>
      )}
    </Pressable>
  );
}
