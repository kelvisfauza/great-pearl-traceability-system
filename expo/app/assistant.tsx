import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { askAssistant, type AskAssistantOutput } from "@/lib/api.gen";
import { signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { PHONE_SCREENS } from "@/lib/phone-screens";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Turn = { id: string; role: "user"; text: string } | { id: string; role: "assistant"; text: string; records: AskAssistantOutput["records"]; links: AskAssistantOutput["links"] };

const IDEAS = ["What is the available stock for Arabica now?", "Which requests are waiting for approval?", "Find a supplier by name or code"];

/** Universal search with its AI: ask in plain words, and open what it finds. */
export default function AssistantScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Turn>>(null);
  const count = useRef(0);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  const firstName = (phase.staff.name || "there").split(" ")[0];

  const ask = async (words: string) => {
    const query = words.trim();
    if (query.length < 2 || busy) return;
    const earlier = turns.slice(-10).map((turn) => ({ role: turn.role, content: turn.text.slice(0, 4000) }));
    const mine: Turn = { id: `t${++count.current}`, role: "user", text: query };
    setTurns((now) => [...now, mine]);
    setDraft("");
    setBusy(true);
    let reply: Turn;
    try {
      const answer = await askAssistant({ query, messages: earlier });
      reply = { id: `t${++count.current}`, role: "assistant", text: answer.answer || "I found nothing to say about that.", records: answer.records, links: answer.links };
    } catch (error) {
      if (signedOut(error)) {
        setBusy(false);
        return void recheckSession();
      }
      reply = {
        id: `t${++count.current}`,
        role: "assistant",
        text: error instanceof BackendUnavailableError ? "Search is not available in this preview." : "The search could not be reached. Check your connection and ask again.",
        records: [],
        links: [],
      };
    }
    setTurns((now) => [...now, reply]);
    setBusy(false);
    requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  };

  const open = (path: string | null) => {
    const screen = path ? PHONE_SCREENS[path] : undefined;
    if (screen) router.push(screen);
  };
  const opens = (path: string | null) => !!path && path in PHONE_SCREENS;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Search", headerBackTitle: "Back" }} />
      <FlatList
        ref={list}
        data={turns}
        keyExtractor={(turn) => turn.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        ListEmptyComponent={
          <View>
            <Text accessibilityRole="header" className="font-display text-foreground" style={{ fontSize: 28, lineHeight: 34 }}>
              What are you looking for, {firstName}?
            </Text>
            <Text variant="caption" className="mt-stack">
              Search suppliers, batches, payments and requests, or ask a question in your own words. You only see what your account may open.
            </Text>
            <View className="mt-group gap-stack">
              {IDEAS.map((idea) => (
                <Pressable key={idea} accessibilityRole="button" accessibilityLabel={idea} onPress={() => void ask(idea)} className="min-h-[52px] justify-center rounded-card bg-card px-inset py-stack active:bg-secondary">
                  <Text>{idea}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        ListFooterComponent={
          busy ? (
            <View accessibilityLabel="Searching" className="mt-item flex-row items-center gap-stack">
              <ActivityIndicator color={colors.primary} />
              <Text variant="caption">Searching the records you may open</Text>
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) =>
          item.role === "user" ? (
            <View className="max-w-[85%] self-end rounded-card bg-primary px-inset py-stack">
              <Text className="text-primary-foreground">{item.text}</Text>
            </View>
          ) : (
            <View>
              <View className="max-w-[92%] self-start rounded-card bg-card px-inset py-stack">
                <Text selectable>{item.text}</Text>
              </View>
              {item.records.length > 0 ? (
                <View className="mt-stack overflow-hidden rounded-card bg-card">
                  {item.records.map((record, index) => {
                    const tappable = opens(record.path);
                    return (
                      <Pressable
                        key={record.id}
                        accessibilityRole={tappable ? "button" : "text"}
                        accessibilityLabel={`${record.kind}, ${record.title}${tappable ? ", opens its screen" : ""}`}
                        disabled={!tappable}
                        onPress={() => open(record.path)}
                        className={`min-h-[56px] flex-row items-center gap-item px-inset py-stack ${tappable ? "active:bg-secondary" : ""} ${index > 0 ? "border-t-hairline border-border" : ""}`}
                      >
                        <View className="flex-1">
                          <Text variant="caption">{record.kind}</Text>
                          <Text className="font-body-medium">{record.title}</Text>
                          {record.detail ? <Text variant="caption">{record.detail}</Text> : null}
                        </View>
                        {tappable ? <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {item.links.some((link) => opens(link.path)) ? (
                <View className="mt-stack flex-row flex-wrap gap-stack">
                  {item.links
                    .filter((link) => opens(link.path))
                    .map((link) => (
                      <Pressable key={link.path} accessibilityRole="button" accessibilityLabel={`Open ${link.label}`} onPress={() => open(link.path)} className="min-h-[44px] items-center justify-center rounded-full bg-input px-4 active:bg-secondary">
                        <Text className="font-body-medium">{link.label}</Text>
                      </Pressable>
                    ))}
                </View>
              ) : null}
            </View>
          )
        }
      />
      <View className="border-t-hairline border-border bg-background" style={{ paddingTop: space.item, paddingBottom: insets.bottom + space.item, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }}>
        <View style={readable} className="flex-row items-end gap-stack">
          <View className="flex-1">
            <Input
              accessibilityLabel="Search or ask a question"
              placeholder="Search or ask a question"
              value={draft}
              onChangeText={setDraft}
              returnKeyType="search"
              onSubmitEditing={() => void ask(draft)}
              maxLength={500}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search"
            accessibilityState={{ disabled: busy || draft.trim().length < 2 }}
            disabled={busy || draft.trim().length < 2}
            onPress={() => void ask(draft)}
            className={`min-h-[48px] min-w-[48px] items-center justify-center rounded-control bg-primary active:bg-primary/90 ${busy || draft.trim().length < 2 ? "opacity-50" : ""}`}
          >
            <SymbolView {...symbolProps("magnifyingglass")} size={20} tintColor={colors.primaryForeground} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[10px]" />;
}
