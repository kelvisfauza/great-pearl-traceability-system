import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { getItPeople, type GetItPeopleOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugandaTime } from "@/lib/format";
import { minutesText, shiftDay, sinceText } from "@/lib/it-form";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Person = GetItPeopleOutput["people"][number];
type SignIn = NonNullable<GetItPeopleOutput["signIns"]>["rows"][number];
type Item = { kind: "person"; row: Person } | { kind: "signIn"; row: SignIn };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: GetItPeopleOutput };
type Tab = "online" | "signins";
const TABS: { value: Tab; label: string }[] = [
  { value: "online", label: "People" },
  { value: "signins", label: "Sign-ins" },
];

export default function ItPeopleScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("online");
  const [day, setDay] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (chosen: string | null, quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await getItPeople(chosen ? { day: chosen } : {}) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load who is online", "the IT Department") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(day, false);
  }, [day, load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;
  const online = data?.people.filter((p) => p.online).length ?? 0;
  const items: Item[] = !data ? [] : tab === "online" ? data.people.map((row) => ({ kind: "person", row })) : (data.signIns?.rows ?? []).map((row) => ({ kind: "signIn", row }));

  const header = (
    <View className="mb-item gap-item">
      <Choice label="Show" value={tab} onChange={setTab} options={TABS} />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading people" className="gap-stack">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[64px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(day, false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {data && tab === "online" ? (
        <Text variant="caption">
          {online} online now, {data.people.length} people seen on the system
        </Text>
      ) : null}
      {data && tab === "signins" ? (
        <View className="gap-stack">
          <View className="flex-row items-center gap-stack">
            <Button variant="tinted" className="min-h-[48px]" accessibilityLabel="Previous day" onPress={() => setDay(shiftDay(data.day, -1))}>
              Earlier
            </Button>
            <Text className="flex-1 text-center font-body-semibold">{data.day === data.today ? "Today" : dayLabel(data.day)}</Text>
            <Button variant="tinted" className={data.day >= data.today ? "min-h-[48px] opacity-50" : "min-h-[48px]"} accessibilityLabel="Next day" disabled={data.day >= data.today} onPress={() => setDay(shiftDay(data.day, 1))}>
              Later
            </Button>
          </View>
          {data.signIns ? (
            <Text variant="caption">
              {data.signIns.total} sign-ins by {data.signIns.people} {data.signIns.people === 1 ? "person" : "people"}, {data.signIns.stillOpen} not signed out
              {data.signIns.total > data.signIns.rows.length ? `. Showing the newest ${data.signIns.rows.length}` : ""}
            </Text>
          ) : (
            <View className="rounded-card bg-card p-inset">
              <Text>Your account cannot read sign-in records. They are open to administrators and Human Resources.</Text>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Online and sign-ins", headerBackTitle: "IT" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => `${item.kind}-${item.row.id}`}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              void load(day, true).finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={header}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          data && (tab === "online" || data.signIns) ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{tab === "online" ? "Nobody has been seen on the system yet." : "Nobody signed in on this day."}</Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        renderItem={({ item }) =>
          item.kind === "person" ? (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">{item.row.name}</Text>
                <Text className={item.row.online ? "font-body-semibold text-primary" : "text-muted-foreground"}>{item.row.online ? (item.row.away ? "Away" : "Online") : sinceText(item.row.lastSeenAt)}</Text>
              </View>
              <Text variant="caption">{[item.row.department, item.row.device, item.row.place].filter(Boolean).join(" · ") || "No device details saved"}</Text>
            </View>
          ) : (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">{item.row.name}</Text>
                <Text className="text-muted-foreground">{ugandaTime(item.row.signedInAt)}</Text>
              </View>
              <Text variant="caption">
                {item.row.signedOutAt ? `Signed out ${ugandaTime(item.row.signedOutAt)}${item.row.minutes !== null ? `, ${minutesText(item.row.minutes)}` : ""}` : "Not signed out"}
              </Text>
              <Text variant="caption">{[item.row.device, item.row.place].filter(Boolean).join(" · ") || "No device details saved"}</Text>
            </View>
          )
        }
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
