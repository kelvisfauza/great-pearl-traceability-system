import * as Linking from "expo-linking";
import { SymbolView } from "expo-symbols";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { attachmentLink } from "@/components/chat/MessageBubble";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listChatMedia, type ListChatMediaOutput } from "@/lib/api.gen";
import { fileSize } from "@/lib/attach-types";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { voiceClock } from "@/lib/voice";

type Item = ListChatMediaOutput["items"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; items: Item[] };

const PHOTO = symbolProps("photo");
const DOCUMENT = symbolProps("doc.text");
const VOICE = symbolProps("mic.fill", { android: "mic" });

/** The photos, documents and voice notes of one chat, newest first; a tap opens one. */
export default function ChatMediaScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    if (!id) return;
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", items: (await listChatMedia({ id })).items });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load this chat's files", "Messages") });
    }
  }, [id, recheckSession]);
  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready || !id) return <Redirect href="/" />;
  const warn = (message: string) => toast.show({ message, symbol: "exclamationmark.triangle" });
  const open = async (item: Item) => {
    try {
      const url = await attachmentLink(item.id);
      if (!url) return warn("This file is no longer available.");
      await Linking.openURL(url);
    } catch {
      warn("We could not open this file. Check your connection and try again.");
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Media and files", headerBackTitle: "Back" }} />
      <FlatList
        data={state.kind === "ready" ? state.items : []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          state.kind === "loading" ? (
            <View accessibilityLabel="Loading files" className="gap-stack">
              {[0, 1, 2, 3].map((i) => (
                <View key={i} className="min-h-[60px] rounded-card bg-muted" />
              ))}
            </View>
          ) : state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          state.kind === "ready" ? (
            <Text variant="caption" className="py-group text-center">
              Photos, documents and voice notes sent in this chat appear here.
            </Text>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item }) => {
          const kind = item.audio ? "Voice note" : item.image ? "Photo" : item.name;
          const detail = [item.mine ? "You" : item.sender, item.audio && item.seconds ? voiceClock(item.seconds) : fileSize(item.size)].filter(Boolean).join(", ");
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${kind}, ${detail}`}
              onPress={() => void open(item)}
              className="min-h-[60px] flex-row items-center gap-item border-b-hairline border-border py-stack active:opacity-60"
            >
              <View className="h-[40px] w-[40px] items-center justify-center rounded-full bg-primary/15">
                <SymbolView {...(item.audio ? VOICE : item.image ? PHOTO : DOCUMENT)} size={20} tintColor={colors.primary} />
              </View>
              <View className="flex-1">
                <Text numberOfLines={1} className="font-body-medium">
                  {kind}
                </Text>
                <Text numberOfLines={1} variant="caption">
                  {detail}
                </Text>
              </View>
              <Text variant="caption">{chatTime(item.at)}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
