import * as Linking from "expo-linking";
import {
  Redirect,
  Stack,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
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
import { MessageActions, type ReportReason } from "@/components/chat/MessageActions";
import { attachmentLink, MessageBubble, type ChatMessage } from "@/components/chat/MessageBubble";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useDoorbell } from "@/lib/doorbell";
import {
  deleteChatMessage,
  reportChatMessage,
  setChatBlock,
  getChatThread,
  reactToMessage,
  sendChatAttachment,
  sendChatMessage,
  startChatAttachment,
  type GetChatThreadOutput,
} from "@/lib/api.gen";
import { pickDocument, pickPhoto, type PickedFile, type PickResult } from "@/lib/attach";
import { uploadFile } from "@/lib/attach-types";
import { chatTime } from "@/lib/call-signal";
import { EMOJI } from "@/lib/emoji";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";
import { cancelVoiceNote, finishVoiceNote, startVoiceNote, stopVoice, VOICE_MAX_SECONDS, voiceClock, voiceNoteSeconds } from "@/lib/voice";

type Message = ChatMessage;
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; thread: GetChatThreadOutput };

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
  // The message being answered, the message whose actions are open, and a voice note being recorded.
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [picked, setPicked] = useState<Message | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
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
    const answering = replyTo;
    if (answering) pending.replyTo = { id: answering.id, sender: answering.mine ? "You" : answering.sender, text: quote(answering) };
    setSending((list) => [...list, pending]);
    setDraft("");
    setReplyTo(null);
    setBusy(true);
    try {
      const result = await sendChatMessage({ id, text, ...(answering ? { replyToId: answering.id } : {}) });
      if (!result.ok) throw new Error(result.message);
      // The saved message takes its place straight away; the full refresh follows without being waited for.
      const sent = result.sent;
      if (sent) setState((now) => (now.kind === "ready" && !now.thread.messages.some((message) => message.id === sent.id) ? { kind: "ready", thread: { ...now.thread, messages: [...now.thread.messages, sent] } } : now));
      void load(true);
    } catch (error) {
      setDraft(text);
      setReplyTo(answering);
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
  }, [busy, draft, id, load, recheckSession, replyTo, warn]);

  // A photo, document or voice note goes up to its one-time address, and is then saved as a message.
  const sendFile = useCallback(
    async (file: PickedFile, what: string, seconds?: number) => {
      const voice = seconds != null;
      const pending: Message = {
        id: `sending-${Date.now()}`,
        mine: true,
        sender: "",
        text: voice ? "Sending voice note" : `Sending ${file.name}`,
        note: false,
        at: new Date().toISOString(),
        read: false,
        sending: true,
      };
      const answering = replyTo;
      setSending((list) => [...list, pending]);
      setReplyTo(null);
      setBusy(true);
      try {
        const details = { id, name: file.name, mime: file.mime, bytes: file.bytes };
        const started = await startChatAttachment(details);
        if (!started.ok || !started.uploadUrl || !started.path) throw new Error(started.message);
        if (!(await uploadFile(started.uploadUrl, file))) throw new Error(`The ${what} did not upload. Check your connection and try again.`);
        const result = await sendChatAttachment({
          ...details,
          path: started.path,
          ...(voice ? { seconds: Math.round(seconds) } : {}),
          ...(answering ? { replyToId: answering.id } : {}),
        });
        if (!result.ok) throw new Error(result.message);
        await load(true);
      } catch (error) {
        setReplyTo(answering);
        if (signedOut(error)) return void recheckSession();
        warn(error instanceof Error && !("status" in error) ? error.message : `The ${what} was not sent. Check your connection and try again.`);
      } finally {
        setSending((list) => list.filter((entry) => entry.id !== pending.id));
        setBusy(false);
      }
    },
    [id, load, recheckSession, replyTo, warn],
  );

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
      await sendFile(chosen.file, what);
    },
    [busy, id, sendFile, warn],
  );

  // ---- Voice notes ----
  const inCall = calls.inCall;
  const startVoice = useCallback(async () => {
    if (busy || recording !== null) return;
    if (inCall) return warn("Finish your call before recording a voice note.");
    setPanel("none");
    Keyboard.dismiss();
    const started = await startVoiceNote();
    if (started === "recording") return setRecording(0);
    warn(
      started === "unavailable"
        ? "Voice notes need the newest version of the app. Update the app and try again."
        : started === "denied"
          ? "Allow the microphone for this app in your phone's settings to record a voice note."
          : "Recording could not start. Try again.",
    );
  }, [busy, inCall, recording, warn]);

  const sendVoice = useCallback(async () => {
    if (recording === null) return;
    setRecording(null);
    const note = await finishVoiceNote();
    if (!note) return warn("The voice note was not recorded. Try again.");
    if (note.seconds < 1) return warn("That voice note was too short. Record a little longer.");
    await sendFile(note.file, "voice note", note.seconds);
  }, [recording, sendFile, warn]);

  const cancelVoice = useCallback(() => {
    setRecording(null);
    void cancelVoiceNote();
  }, []);

  // The clock beside the red dot; a note that reaches the longest length is sent as it is.
  const recordingNow = recording !== null;
  useEffect(() => {
    if (!recordingNow) return;
    const timer = setInterval(() => setRecording(Math.floor(voiceNoteSeconds())), 500);
    return () => clearInterval(timer);
  }, [recordingNow]);
  useEffect(() => {
    if (recording !== null && recording >= VOICE_MAX_SECONDS) void sendVoice();
  }, [recording, sendVoice]);
  // A call starting, or leaving the chat, ends a recording and stops a voice note that is playing.
  useEffect(() => {
    if (inCall) {
      cancelVoice();
      stopVoice();
    }
  }, [cancelVoice, inCall]);
  useEffect(
    () => () => {
      void cancelVoiceNote();
      stopVoice();
    },
    [],
  );

  // ---- Reply, reactions and delete ----
  const reply = useCallback((message: Message) => {
    setPicked(null);
    setReplyTo(message);
  }, []);

  const changeMessages = useCallback((change: (messages: Message[]) => Message[]) => {
    setState((now) => (now.kind === "ready" ? { kind: "ready", thread: { ...now.thread, messages: change(now.thread.messages) } } : now));
  }, []);

  const react = useCallback(
    async (message: Message, emoji: string | null) => {
      setPicked(null);
      // The reaction shows at once and is put right from the server's answer.
      const before = message.reactions ?? [];
      const without = before.map((entry) => (entry.mine ? { ...entry, count: entry.count - 1, mine: false } : entry)).filter((entry) => entry.count > 0);
      const guess = emoji === null ? without : without.some((entry) => entry.emoji === emoji) ? without.map((entry) => (entry.emoji === emoji ? { ...entry, count: entry.count + 1, mine: true } : entry)) : [...without, { emoji, count: 1, mine: true }];
      const show = (reactions: typeof before) => changeMessages((list) => list.map((entry) => (entry.id === message.id ? { ...entry, reactions } : entry)));
      show(guess);
      try {
        const result = await reactToMessage({ messageId: message.id, emoji });
        if (!result.ok) {
          show(before);
          return warn(result.message);
        }
        show(result.reactions);
      } catch (error) {
        show(before);
        if (signedOut(error)) return void recheckSession();
        warn("The reaction was not saved. Check your connection and try again.");
      }
    },
    [changeMessages, recheckSession, warn],
  );

  const remove = useCallback(
    async (message: Message, scope: "me" | "everyone") => {
      setPicked(null);
      setReplyTo((now) => (now?.id === message.id ? null : now));
      changeMessages((list) => list.filter((entry) => entry.id !== message.id));
      try {
        const result = await deleteChatMessage({ messageId: message.id, scope });
        if (!result.ok) {
          warn(result.message);
          return void load(true);
        }
        toast.show({ message: scope === "me" ? "Deleted for you" : "Deleted for everyone", symbol: "trash" });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        warn("The message was not deleted. Check your connection and try again.");
        void load(true);
      }
    },
    [changeMessages, load, recheckSession, toast, warn],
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

  const report = useCallback(
    async (message: Message, reason: ReportReason) => {
      setPicked(null);
      try {
        const result = await reportChatMessage({ messageId: message.id, reason });
        if (!result.ok) return warn(result.message);
        toast.show({ message: "Reported. An administrator will review it.", symbol: "flag" });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        warn("The report was not sent. Check your connection and try again.");
      }
    },
    [recheckSession, toast, warn],
  );

  const block = useCallback(
    async (message: Message) => {
      setPicked(null);
      const person = message.senderId;
      if (!person) return;
      try {
        const result = await setChatBlock({ userId: person, blocked: true });
        if (!result.ok) return warn(result.message);
        // Their messages leave this view at once.
        setReplyTo((now) => (now?.senderId === person ? null : now));
        changeMessages((list) => list.filter((entry) => entry.senderId !== person));
        toast.show({ message: `${message.sender} is blocked`, symbol: "hand.raised" });
        void load(true);
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        warn("That person was not blocked. Check your connection and try again.");
      }
    },
    [changeMessages, load, recheckSession, toast, warn],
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}${thread?.status ? `, ${thread.status}` : ""}. Open chat details`}
            onPress={() => router.push({ pathname: "/chat-info", params: { id, title } })}
            className="min-h-[44px] flex-1 flex-row items-center active:opacity-60"
          >
            <Avatar
              name={title}
              photo={thread?.photo ?? null}
              online={thread?.online === true}
              size={40}
            />
            <View className="ml-stack flex-1">
              <Text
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
          </Pressable>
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
            <MessageBubble message={item} group={group} onOpen={open} onReply={reply} onActions={setPicked} onProblem={warn} />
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
          {replyTo ? (
            <View className="mb-stack flex-row items-center rounded-[10px] border-l-[3px] border-primary bg-muted pl-3" style={readable}>
              <View className="flex-1 py-inline">
                <Text numberOfLines={1} className="text-xs font-body-semibold text-primary">
                  Replying to {replyTo.mine ? "yourself" : replyTo.sender}
                </Text>
                <Text numberOfLines={1} variant="caption">
                  {quote(replyTo)}
                </Text>
              </View>
              <IconButton symbol="close" label="Cancel reply" onPress={() => setReplyTo(null)} />
            </View>
          ) : null}
          {recording !== null ? (
            <View className="flex-row items-center" style={readable}>
              <IconButton symbol="trash" label="Discard voice note" onPress={cancelVoice} />
              <View accessibilityLiveRegion="polite" className="mx-inline min-h-[44px] flex-1 flex-row items-center gap-stack">
                <View className="h-[10px] w-[10px] rounded-full bg-destructive" />
                <Text className="flex-1 font-body-semibold">Recording {voiceClock(recording)}</Text>
              </View>
              <IconButton symbol="send" label="Send voice note" filled onPress={() => void sendVoice()} />
            </View>
          ) : (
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
            {draft.trim() ? (
              <IconButton symbol="send" label="Send message" filled disabled={busy} onPress={() => void send()} />
            ) : (
              <IconButton symbol="mic" label="Record a voice note" filled disabled={busy} onPress={() => void startVoice()} />
            )}
          </View>
          )}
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
        <MessageActions message={picked} onClose={() => setPicked(null)} onReact={(message, emoji) => void react(message, emoji)} onReply={reply} onDelete={(message, scope) => void remove(message, scope)} onReport={(message, reason) => void report(message, reason)} onBlock={(message) => void block(message)} />
      </View>
    </KeyboardAvoidingView>
  );
}

/** The words a message is quoted with above a reply. */
function quote(message: Message): string {
  const attachment = message.attachment ?? null;
  return attachment?.audio ? "Voice message" : attachment?.image ? "Photo" : attachment ? attachment.name : message.text;
}

function Gap() {
  return <View className="h-[6px]" />;
}
