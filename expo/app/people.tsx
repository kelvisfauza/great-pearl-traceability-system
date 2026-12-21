import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CALLS_UNAVAILABLE, useCalls } from "@/components/calls/CallProvider";
import { IconButton } from "@/components/chat/IconButton";
import { Avatar } from "@/components/chat/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  listChatPeople,
  openChat,
  type ListChatPeopleOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Person = ListChatPeopleOutput["people"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; people: Person[] };

/** Choosing a colleague to message or to call. */
export default function PeopleScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ mode?: string; with?: string }>();
  const calling = params.mode === "call";
  const grouping = params.mode === "group";
  // The people chosen for a group call; the person whose chat it was started from is already in.
  const [chosen, setChosen] = useState<string[]>(
    typeof params.with === "string" && params.with ? [params.with] : [],
  );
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
      setState({
        kind: "error",
        message: failureWords(error, "load your colleagues", "Messages"),
      });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  // The whole staff list is short, so it is searched on the phone as each letter is typed.
  const people = useMemo(() => {
    if (state.kind !== "ready") return [];
    const wanted = search.trim().toLowerCase();
    return wanted
      ? state.people.filter((person) =>
          `${person.name} ${person.department} ${person.position}`
            .toLowerCase()
            .includes(wanted),
        )
      : state.people;
  }, [search, state]);

  const choose = useCallback(
    async (person: Person) => {
      if (grouping)
        return setChosen((list) =>
          list.includes(person.userId)
            ? list.filter((entry) => entry !== person.userId)
            : [...list, person.userId],
        );
      if (calling)
        return calls.startCall({ userId: person.userId, name: person.name });
      if (opening) return;
      setOpening(person.userId);
      try {
        const chat = await openChat({ userId: person.userId });
        router.replace({
          pathname: "/message-thread",
          params: { id: chat.id, title: chat.title },
        });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        toast.show({
          message: failureWords(
            error,
            `open a conversation with ${person.name}`,
            "Messages",
          ),
          symbol: "exclamationmark.triangle",
        });
      } finally {
        setOpening(null);
      }
    },
    [calling, calls, grouping, opening, recheckSession, router, toast],
  );

  const startGroup = (video: boolean) => {
    if (state.kind !== "ready") return;
    const people = state.people
      .filter((person) => chosen.includes(person.userId))
      .map((person) => ({ userId: person.userId, name: person.name }));
    if (people.length === 0) return;
    router.back();
    calls.startGroupCall({ people, video });
  };

  if (!ready) return <Redirect href="/" />;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: grouping ? "Group call" : calling ? "New call" : "New chat",
            headerBackTitle: "Back",
          }}
        />
        <FlatList
          data={people}
          keyExtractor={(row) => row.userId}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={
            <View>
              {(calling || grouping) && !calls.available ? (
                <View className="mb-item rounded-card bg-card p-inset">
                  <Text>{CALLS_UNAVAILABLE}</Text>
                </View>
              ) : null}
              {grouping ? (
                <Text variant="caption" className="mb-item">
                  Choose up to 7 colleagues, then start the call below.
                </Text>
              ) : null}
              <Input
                accessibilityLabel="Search colleagues"
                placeholder="Search name or department"
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                returnKeyType="search"
                className="mb-item"
              />
              {state.kind === "loading" ? (
                <View
                  accessibilityLabel="Loading colleagues"
                  className="gap-stack"
                >
                  {[0, 1, 2, 3, 4].map((i) => (
                    <View
                      key={i}
                      className="min-h-[60px] rounded-card bg-muted"
                    />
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
                <Text className="font-body-semibold">
                  No colleague matches that search
                </Text>
                <Text variant="caption" className="mt-inline">
                  Try part of the name or the department.
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: (grouping ? 0 : insets.bottom) + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => {
            const picked = chosen.includes(item.userId);
            return (
              <View className="min-h-[60px] flex-row items-center gap-stack rounded-card bg-card pl-inset pr-stack">
                <Pressable
                  accessibilityRole={grouping ? "checkbox" : "button"}
                  {...(grouping ? { "aria-checked": picked } : {})}
                  accessibilityLabel={
                    grouping
                      ? item.name
                      : `${calling ? "Voice call" : "Message"} ${item.name}`
                  }
                  disabled={opening !== null}
                  onPress={() => void choose(item)}
                  className="min-h-[60px] flex-1 flex-row items-center gap-item py-item active:opacity-70"
                >
                  <Avatar
                    name={item.name}
                    photo={item.photo ?? null}
                    size={40}
                  />
                  <View className="flex-1">
                    <Text className="font-body-semibold">{item.name}</Text>
                    <Text variant="caption">
                      {[item.position, item.department]
                        .filter(Boolean)
                        .join(", ") || "Staff"}
                    </Text>
                  </View>
                  <SymbolView
                    {...symbolProps(
                      grouping
                        ? picked
                          ? "checkmark.circle.fill"
                          : "circle"
                        : calling
                          ? "phone.fill"
                          : "message",
                      grouping
                        ? {
                            android: picked
                              ? "check_circle"
                              : "radio_button_unchecked",
                          }
                        : {},
                    )}
                    size={22}
                    tintColor={colors.primary}
                  />
                </Pressable>
                {calling ? (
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
                ) : null}
              </View>
            );
          }}
        />
        {grouping ? (
          <View
            className="flex-row gap-stack border-t-hairline border-border bg-background"
            style={{
              paddingTop: space.item,
              paddingBottom: insets.bottom + space.item,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            }}
          >
            <Button
              className="min-h-[52px] flex-1"
              disabled={chosen.length === 0}
              onPress={() => startGroup(false)}
            >
              {`Voice call (${chosen.length})`}
            </Button>
            <Button
              variant="tinted"
              className="min-h-[52px] flex-1"
              disabled={chosen.length === 0}
              onPress={() => startGroup(true)}
            >
              Video call
            </Button>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
