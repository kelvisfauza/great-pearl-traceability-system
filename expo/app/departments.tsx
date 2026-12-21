import { Redirect, Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ApiError, getStaffMenu, type GetStaffMenuOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

// Departments with a phone-made screen, by their menu key; the rest open their website screen.
const PHONE_SCREENS: Record<string, "/dashboard" | "/sales" | "/sampling-orders" | "/approvals" | "/store" | "/quality" | "/inventory" | "/procurement" | "/procurement-review" | "/payment-tracker" | "/milling" | "/eudr" | "/vault" | "/suppliers" | "/leave" | "/treasury" | "/trade" | "/it" | "/settings" | "/christmas-gifts"> = {
  "/": "/dashboard",
  "/sales-marketing": "/sales",
  "/store": "/store",
  "/quality-control?tab=sampling-orders": "/sampling-orders",
  "/approvals": "/approvals",
  "/quality-control": "/quality",
  "/inventory": "/inventory",
  "/procurement": "/procurement",
  "/procurement-review": "/procurement-review",
  "/payment-tracker": "/payment-tracker",
  "/milling": "/milling",
  "/eudr-documentation": "/eudr",
  "/vault": "/vault",
  "/suppliers": "/suppliers",
  "/apply-leave": "/leave",
  "/admin/treasury": "/treasury",
  "/data-analyst": "/trade",
  "/it-department": "/it",
  "/settings": "/settings",
  "/christmas-gifts": "/christmas-gifts",
};

// Asked for on the phone and not rebuilt yet: these still open the website. Every other page without a phone
// screen is left out of the app.
const WEBSITE_FOR_NOW = new Set(["/admin/lunch-allowances"]);
const shown = (key: string) => key in PHONE_SCREENS || WEBSITE_FOR_NOW.has(key);

type Section = GetStaffMenuOutput["sections"][number];
type Item = Section["items"][number];
type MenuState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; sections: Section[] };

export default function DepartmentsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [menu, setMenu] = useState<MenuState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setMenu({ kind: "loading" });
      try {
        const sections = (await getStaffMenu()).sections.map((section) => ({ ...section, items: section.items.filter((item) => shown(item.key)) }));
        setMenu({ kind: "ready", sections: sections.filter((section) => section.items.length > 0) });
      } catch (error) {
        // An account disabled or signed out elsewhere goes back through the sign-in checks.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          void recheckSession();
          return;
        }
        if (quiet) return;
        setMenu({
          kind: "error",
          message:
            error instanceof BackendUnavailableError
              ? "Departments are not available here."
              : "We could not load your departments. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  const open = useCallback(async (item: Item) => {
    setOpenFailed(null);
    const screen = PHONE_SCREENS[item.key] ?? null;
    if (screen) {
      router.push({ pathname: screen, params: { url: item.url } });
      return;
    }
    try {
      await WebBrowser.openBrowserAsync(item.url, { toolbarColor: brand.emerald, controlsColor: brand.gold });
    } catch {
      setOpenFailed(`We could not open ${item.name}. Try again.`);
    }
  }, [router]);

  if (!ready) return <Redirect href="/" />;

  const sections = menu.kind === "ready" ? menu.sections.map((section) => ({ ...section, data: section.items })) : [];
  const header =
    menu.kind === "loading" ? (
      <View accessibilityLabel="Loading departments" className="gap-stack">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} className="min-h-[52px] rounded-card bg-muted" />
        ))}
      </View>
    ) : menu.kind === "error" ? (
      <View className="rounded-card bg-card p-inset">
        <Text>{menu.message}</Text>
        <Button className="mt-item" onPress={() => void load(false)}>
          Try again
        </Button>
      </View>
    ) : openFailed ? (
      <View className="mb-item rounded-card bg-card p-inset">
        <Text>{openFailed}</Text>
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Departments", headerBackTitle: "Home" }} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.key}
        stickySectionHeadersEnabled={false}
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
          menu.kind === "ready" ? (
            <Text variant="caption" className="mt-group">
              Departments without a screen in the app yet open their website screen; the first time, sign in there once.
            </Text>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            className={`mb-stack font-body-semibold text-lg ${section.title === sections[0]?.title ? "" : "mt-group"}`}
          >
            {section.title}
          </Text>
        )}
        renderItem={({ item, index, section }) => {
          const last = index === section.data.length - 1;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => void open(item)}
              className={`min-h-[52px] flex-row items-center gap-item bg-card px-inset py-item active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
            >
              <Text className="flex-1 font-body-medium">{item.name}</Text>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}
