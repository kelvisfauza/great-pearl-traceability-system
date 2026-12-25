import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  SectionList,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LockCallCard } from "@/components/settings/LockCallCard";
import { NotificationsCard } from "@/components/settings/NotificationsCard";
import { PhotoChanger } from "@/components/settings/PhotoChanger";
import { QuickSignInCard } from "@/components/settings/QuickSignInCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getMySettings, type GetMySettingsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type Tool = NonNullable<
  GetMySettingsOutput["systemSettings"]
>[number]["items"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetMySettingsOutput };

// Where each control opens in the app; a control with no entry opens its website control.
type Screen =
  | "/it-maintenance"
  | "/it-accounts"
  | "/treasury"
  | "/suppliers"
  | "/quality"
  | "/approvals"
  | "/wallet-ops"
  | { pathname: "/settings-control" | "/settings-records"; params: { id: string } };
const form = (id: string): Screen => ({ pathname: "/settings-control", params: { id } });
const list = (id: string): Screen => ({ pathname: "/settings-records", params: { id } });
const PHONE_SCREENS: Record<string, Screen> = {
  "tool:maintenance": "/it-maintenance",
  "tool:accounts": "/it-accounts",
  "tool:permissions": "/it-accounts",
  "tool:users": "/it-accounts",
  "tool:overview": "/it-accounts",
  "tool:quick-permission": "/it-accounts",
  "tool:deletions": "/approvals",
  "tool:wallet-ops": "/wallet-ops",
  "tool:automation": form("automation"),
  "tool:sunday": form("sunday"),
  "tool:loyalty-awards": form("loyalty-awards"),
  "tool:overdraft": form("overdraft"),
  "tool:loans": form("loans"),
  "tool:providers": form("providers"),
  "tool:reminders": form("reminders"),
  "tool:display-tv": form("display-tv"),
  "tool:security": form("security"),
  "tool:downtime": form("downtime"),
  "tool:message-checks": list("message-checks"),
  "tool:audit": list("audit"),
  "/admin/payout-status": list("payouts"),
  "/admin/treasury": "/treasury",
  "/suppliers": "/suppliers",
  "/quality-control": "/quality",
  "/approvals": "/approvals",
};

export default function SettingsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getMySettings() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(error, "load your settings", "Settings"),
          });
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
      // Returning from the profile form shows what was saved.
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const profile = desk?.profile;
  const term = search.trim().toLowerCase();
  const sections = (desk?.systemSettings ?? [])
    .map((section) => ({
      title: section.title,
      data: section.items.filter(
        (item) =>
          !term ||
          `${item.title} ${item.keywords} ${section.title}`
            .toLowerCase()
            .includes(term),
      ),
    }))
    .filter((section) => section.data.length > 0);

  const open = async (tool: Tool) => {
    setOpenFailed(null);
    const screen = PHONE_SCREENS[tool.key] ?? null;
    if (screen) return router.push(screen);
    try {
      await WebBrowser.openBrowserAsync(tool.url, {
        toolbarColor: brand.emerald,
        controlsColor: brand.gold,
      });
    } catch {
      setOpenFailed(`We could not open ${tool.title}. Try again.`);
    }
  };

  const header = (
    <View className="gap-item">
      <NotificationsCard />
      <QuickSignInCard />
      <LockCallCard />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your settings" className="gap-item">
          <View className="min-h-[200px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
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
      {profile ? (
        <View className="rounded-card bg-card p-inset">
          <Text variant="caption">My profile</Text>
          <View className="mt-stack">
            <PhotoChanger
              name={profile.name}
              photo={profile.photo ?? null}
              onSignedOut={() => void recheckSession()}
              onSaved={(photo) =>
                setState((now) =>
                  now.kind === "ready"
                    ? {
                        kind: "ready",
                        desk: {
                          ...now.desk,
                          profile: { ...now.desk.profile, photo },
                        },
                      }
                    : now,
                )
              }
            />
          </View>
          <Text
            className="mt-item font-display text-foreground"
            style={{ fontSize: 26, lineHeight: 34 }}
          >
            {profile.name}
          </Text>
          <Text variant="caption">
            {[profile.position, profile.department, profile.staffNumber]
              .filter(Boolean)
              .join(" · ") || profile.role}
          </Text>
          <Line label="Email" value={profile.email} />
          <Line label="Phone" value={profile.phone ?? "Not saved"} />
          <Line label="Address" value={profile.address ?? "Not saved"} />
          <Line
            label="Emergency contact"
            value={profile.emergencyContact ?? "Not saved"}
          />
          <Button
            variant="tinted"
            className="mt-item min-h-[48px]"
            onPress={() => router.push("/settings-profile")}
          >
            Edit my contact details
          </Button>
          <Button
            variant="tinted"
            className="mt-stack min-h-[48px]"
            onPress={() => router.push("/settings-password")}
          >
            Change my password
          </Button>
          <Text variant="caption" className="mt-stack">
            Your name, position and department are kept by HR. Ask HR to
            correct them.
          </Text>
        </View>
      ) : null}
      {desk?.systemSettings ? (
        <View className="gap-stack">
          <Text className="mt-stack font-body-semibold">System Settings</Text>
          <Input
            accessibilityLabel="Search settings"
            placeholder="Search settings"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {openFailed ? (
            <View
              accessibilityRole="alert"
              className="rounded-card bg-card p-inset"
            >
              <Text>{openFailed}</Text>
            </View>
          ) : null}
          {sections.length === 0 ? (
            <View className="rounded-card bg-card p-inset">
              <Text>No setting matches that search.</Text>
              <Button
                variant="ghost"
                className="mt-stack"
                onPress={() => setSearch("")}
              >
                Clear search
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: "Settings",
            headerBackTitle: "Back",
          }}
        />
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.key}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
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
          ListHeaderComponent={header}
          ListFooterComponent={
            desk?.systemSettings ? (
              <Text variant="caption" className="mt-group">
                Controls marked Website do not have a screen in the app yet and
                open on the website; the first time, sign in there once. The
                advanced tools are on the website only.
              </Text>
            ) : undefined
          }
          renderSectionHeader={({ section }) => (
            <Text variant="caption" className="mb-stack mt-item">
              {section.title}
            </Text>
          )}
          ItemSeparatorComponent={Gap}
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => void open(item)}
              className="min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-4 py-3 active:bg-secondary"
            >
              <Text className="flex-1 font-body-medium">{item.title}</Text>
              <Text variant="caption">
                {PHONE_SCREENS[item.key] ? "In the app" : "Website"}
              </Text>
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

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-stack flex-row items-start gap-item">
      <Text variant="caption" className="min-w-[96px]">
        {label}
      </Text>
      <Text className="flex-1 text-right">{value}</Text>
    </View>
  );
}
