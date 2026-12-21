import { Redirect, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCalls } from "@/components/calls/CallProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getChatThread, sendChatMessage, type GetChatThreadOutput } from "@/lib/api.gen";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Message = GetChatThreadOutput["messages"][number] & { sending?: boolean };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; thread: GetChatThreadOutput };

export default function MessageThreadScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const calls = useCalls();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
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
        if (!quiet) setState({ kind: "error", message: failureWords(error, "open this conversation", "Messages") });
      }
    },
    [id, recheckSession],
  );

  // New messages are looked for while the conversation is open.
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void load(loaded.current);
      const timer = setInterval(() => void load(true), 6000);
      return () => clearInterval(timer);
    }, [load, ready]),
  );

  const thread = state.kind === "ready" ? state.thread : null;
  // Newest first, for a list that grows upward from the message box.
  const rows = useMemo(() => [...(thread?.messages ?? []), ...sending].reverse(), [thread, sending]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy || !id) return;
    // The message shows at once and is confirmed when the server has saved it.
    const pending: Message = { id: `sending-${Date.now()}`, mine: true, sender: "", text, note: false, at: new Date().toISOString(), read: false, sending: true };
    setSending((list) => [...list, pending]);
    setDraft("");
    setBusy(true);
    try {
      const result = await sendChatMessage({ id, text });
      if (!result.ok) throw new Error(result.message);
      await load(true);
    } catch (error) {
      setDraft(text);
      if (signedOut(error)) return void recheckSession();
      toast.show({ message: error instanceof Error && !("status" in error) ? error.message : "The message was not sent. Check your connection and try again.", symbol: "exclamationmark.triangle" });
    } finally {
      setSending((list) => list.filter((entry) => entry.id !== pending.id));
      setBusy(false);
    }
  }, [busy, draft, id, load, recheckSession, toast]);

  if (!ready || !id) return <Redirect href="/" />;
  const title = thread?.title ?? (typeof params.title === "string" ? params.title : "Conversation");
  const other = thread?.otherUserId ?? null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title,
            headerBackTitle: "Back",
            headerRight: other
              ? () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${title}`}
                    onPress={() => calls.startCall({ userId: other, name: title })}
                    className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                  >
                    <SymbolView {...symbolProps("phone.fill")} size={22} tintColor={colors.primary} />
                  </Pressable>
                )
              : undefined,
          }}
        />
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
              <View accessibilityLabel="Loading conversation" className="items-center py-group">
                <ActivityIndicator color={colors.primary} />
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
          contentContainerStyle={[readable, { paddingVertical: space.item, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          renderItem={({ item }) => <Bubble message={item} group={thread?.group ?? false} />}
        />
        <View
          className="border-t-hairline border-border bg-background"
          style={{ paddingTop: space.stack, paddingBottom: insets.bottom + space.stack, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }}
        >
          <View className="flex-row items-end gap-stack" style={readable}>
            <Input
              accessibilityLabel="Message"
              placeholder="Write a message"
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={2000}
              className="max-h-[120px] flex-1"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !draft.trim() || busy }}
              disabled={!draft.trim() || busy}
              onPress={() => void send()}
              className={`min-h-[44px] min-w-[64px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90 ${!draft.trim() || busy ? "opacity-50" : ""}`}
            >
              <Text className="font-body-semibold text-primary-foreground">Send</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[6px]" />;
}

function Bubble({ message, group }: { message: Message; group: boolean }) {
  if (message.note) {
    return (
      <Text variant="caption" className="py-inline text-center">
        {message.text}, {chatTime(message.at)}
      </Text>
    );
  }
  return (
    <View className={message.mine ? "items-end" : "items-start"}>
      <View className={`max-w-[84%] rounded-card px-inset py-stack ${message.mine ? "bg-primary" : "bg-card"}`}>
        {group && !message.mine ? <Text className="mb-inline text-xs font-body-semibold text-primary">{message.sender}</Text> : null}
        <Text className={message.mine ? "text-primary-foreground" : "text-foreground"}>{message.text}</Text>
      </View>
      <Text variant="caption" className="mt-inline text-xs">
        {message.sending ? "Sending" : `${chatTime(message.at)}${message.mine ? (message.read ? ", read" : ", sent") : ""}`}
      </Text>
    </View>
  );
}
