import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CALLS_UNAVAILABLE, useCalls } from "@/components/calls/CallProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listChatPeople, openChat, type ListChatPeopleOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Person = ListChatPeopleOutput["people"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; people: Person[] };

/** Choosing a colleague to message or to call. */
export default function PeopleScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ mode?: string }>();
  const calling = params.mode === "call";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const calls = useCalls();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [opening, setOpening] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", people: (await listChatPeople({})).people });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load your colleagues", "Messages") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  // The whole staff list is short, so it is searched on the phone as each letter is typed.
  const people = useMemo(() => {
    if (state.kind !== "ready") return [];
    const wanted = search.trim().toLowerCase();
    return wanted ? state.people.filter((person) => `${person.name} ${person.department} ${person.position}`.toLowerCase().includes(wanted)) : state.people;
  }, [search, state]);

  const choose = useCallback(
    async (person: Person) => {
      if (calling) return calls.startCall({ userId: person.userId, name: person.name });
      if (opening) return;
      setOpening(person.userId);
      try {
        const chat = await openChat({ userId: person.userId });
        router.replace({ pathname: "/message-thread", params: { id: chat.id, title: chat.title } });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        toast.show({ message: failureWords(error, `open a conversation with ${person.name}`, "Messages"), symbol: "exclamationmark.triangle" });
      } finally {
        setOpening(null);
      }
    },
    [calling, calls, opening, recheckSession, router, toast],
  );

  if (!ready) return <Redirect href="/" />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: calling ? "Call a colleague" : "New message", headerBackTitle: "Back" }} />
        <FlatList
          data={people}
          keyExtractor={(row) => row.userId}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={
            <View>
              {calling && !calls.available ? (
                <View className="mb-item rounded-card bg-card p-inset">
                  <Text>{CALLS_UNAVAILABLE}</Text>
                </View>
              ) : null}
              <Input accessibilityLabel="Search colleagues" placeholder="Search name or department" value={search} onChangeText={setSearch} autoCorrect={false} returnKeyType="search" className="mb-item" />
              {state.kind === "loading" ? (
                <View accessibilityLabel="Loading colleagues" className="gap-stack">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <View key={i} className="min-h-[60px] rounded-card bg-muted" />
                  ))}
                </View>
              ) : null}
              {state.kind === "error" ? (
                <View className="rounded-card bg-card p-inset">
                  <Text>{state.message}</Text>
                  <Button className="mt-item" onPress={() => void load()}>
                    Try again
                  </Button>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            state.kind === "ready" ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">No colleague matches that search</Text>
                <Text variant="caption" className="mt-inline">
                  Try part of the name or the department.
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${calling ? "Call" : "Message"} ${item.name}`}
              disabled={opening !== null}
              onPress={() => void choose(item)}
              className="min-h-[60px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:opacity-70"
            >
              <View className="flex-1">
                <Text className="font-body-semibold">{item.name}</Text>
                <Text variant="caption">{[item.position, item.department].filter(Boolean).join(", ") || "Staff"}</Text>
              </View>
              <SymbolView {...symbolProps(calling ? "phone.fill" : "message")} size={20} tintColor={colors.primary} />
            </Pressable>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
