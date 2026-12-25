import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { searchChat, type SearchChatOutput } from "@/lib/api.gen";
import { chatTime } from "@/lib/call-signal";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Match = SearchChatOutput["matches"][number];
type State = { kind: "idle" } | { kind: "searching" } | { kind: "error"; message: string } | { kind: "ready"; matches: Match[]; more: boolean };

/** Finds written messages in one chat that contain the typed words. */
export default function ChatSearchScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const asked = useRef(0);
  const ready = phase.kind === "ready";
  const words = text.trim();

  // The search runs shortly after typing stops; an answer to an earlier search never replaces a later one.
  useEffect(() => {
    if (!ready || !id) return;
    if (words.length < 2) return setState({ kind: "idle" });
    const turn = ++asked.current;
    setState({ kind: "searching" });
    const timer = setTimeout(async () => {
      try {
        const found = await searchChat({ id, text: words });
        if (turn === asked.current) setState({ kind: "ready", ...found });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (turn === asked.current) setState({ kind: "error", message: failureWords(error, "search this chat", "Messages") });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [id, ready, recheckSession, words]);

  if (!ready || !id) return <Redirect href="/" />;
  const title = typeof params.title === "string" && params.title ? params.title : "this chat";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Search", headerBackTitle: "Back" }} />
        <FlatList
          data={state.kind === "ready" ? state.matches : []}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View className="mb-item">
              <Input accessibilityLabel="Search messages" placeholder={`Search messages with ${title}`} value={text} onChangeText={setText} autoFocus autoCorrect={false} returnKeyType="search" maxLength={80} />
              <Text accessibilityLiveRegion="polite" variant="caption" className="mt-stack">
                {state.kind === "idle"
                  ? "Type at least two letters."
                  : state.kind === "searching"
                    ? "Searching"
                    : state.kind === "error"
                      ? state.message
                      : state.matches.length === 0
                        ? "No message has those words."
                        : state.more
                          ? "Showing the newest 50 matches."
                          : state.matches.length === 1
                            ? "1 message found"
                            : `${state.matches.length} messages found`}
              </Text>
            </View>
          }
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
          renderItem={({ item }) => (
            <View className="border-b-hairline border-border py-item">
              <View className="flex-row items-baseline gap-stack">
                <Text numberOfLines={1} className="flex-1 text-sm font-body-semibold text-primary">
                  {item.mine ? "You" : item.sender}
                </Text>
                <Text variant="caption">{chatTime(item.at)}</Text>
              </View>
              <Text className="mt-inline">{item.text}</Text>
            </View>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
