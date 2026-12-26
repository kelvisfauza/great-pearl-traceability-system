import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getItDesk, type GetItDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetItDeskOutput };
const count = (n: number) => n.toLocaleString("en-US");

export default function ItScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getItDesk() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the IT Department", "the IT Department") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      // Returning from the maintenance switch or an error list shows the new figures.
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const m = desk?.maintenance;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "IT Department", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              void load(true).finally(() => setRefreshing(false));
            }}
          />
        }
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading the IT Department" className="gap-item">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} className="min-h-[76px] rounded-card bg-muted" />
            ))}
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            <Button className="mt-item" onPress={() => void load(false)}>
              Try again
            </Button>
          </View>
        ) : null}
        {desk && m ? (
          <View className="gap-item">
            {m.on || m.scheduledOn ? (
              <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold text-destructive">{m.on ? "Maintenance is on" : "Scheduled downtime is running"}</Text>
                <Text className="mt-inline">{(m.on ? m.reason : m.scheduledReason) ?? "The published site is closed to staff."}</Text>
                {(m.on ? m.backAt : m.scheduledBackAt) ? <Text variant="caption">Expected back {ugandaTime((m.on ? m.backAt : m.scheduledBackAt) ?? "")}</Text> : null}
              </View>
            ) : null}
            <Row title="Who is online and sign-ins" detail={`${count(desk.onlineNow)} online now`} onPress={() => router.push("/it-people")} />
            <Row
              title="Errors and failed texts"
              detail={`${count(desk.openErrors)} unresolved ${desk.openErrors === 1 ? "error" : "errors"}, ${count(desk.failedTextsThisWeek)} failed ${desk.failedTextsThisWeek === 1 ? "text" : "texts"} this week`}
              onPress={() => router.push("/it-problems")}
            />
            <Row
              title="Maintenance switch"
              detail={m.on ? "On: the published site is closed" : desk.isAdministrator ? "Off" : "Off. Only administrators can switch it"}
              onPress={() => router.push("/it-maintenance")}
            />
            {desk.isAdministrator ? (
              <>
                <Row title="Create a new user" detail="Make a sign-in and password for a new staff member" onPress={() => router.push("/hr-user-new")} />
                <Row title="User accounts" detail="Disable or enable an account, change permissions" onPress={() => router.push("/it-accounts")} />
                <Row title="Password resets" detail="Approve or reject a new password someone asked for" onPress={() => router.push("/password-resets")} />
              </>
            ) : (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">User accounts</Text>
                <Text variant="caption">Staff accounts are open to administrators only.</Text>
              </View>
            )}
            <Text variant="caption" className="mt-stack">
              Attendance, the email tracker, reminders, deletions, security, backups and scheduled downtime are on the website.
            </Text>
            {url ? (
              <Button
                variant="tinted"
                className="min-h-[48px]"
                onPress={() => void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(() => undefined)}
              >
                Open the IT Department on the website
              </Button>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Row({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} className="min-h-[64px] justify-center rounded-card bg-card p-inset active:bg-secondary">
      <Text className="font-body-semibold">{title}</Text>
      <Text variant="caption">{detail}</Text>
    </Pressable>
  );
}
