import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ApiError, getStaffMenu, type GetStaffMenuOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

// Departments with a phone-made screen, by their menu key; the rest open their website screen.
const PHONE_SCREENS: Record<
  string,
  | "/dashboard"
  | "/lunch"
  | "/per-diem"
  | "/sales"
  | "/sampling-orders"
  | "/approvals"
  | "/store"
  | "/quality"
  | "/inventory"
  | "/procurement"
  | "/procurement-review"
  | "/payment-tracker"
  | "/milling"
  | "/eudr"
  | "/vault"
  | "/suppliers"
  | "/leave"
  | "/treasury"
  | "/trade"
  | "/it"
  | "/settings"
  | "/christmas-gifts"
  | "/loan-tracker"
> = {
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
  "/admin/lunch-allowances": "/lunch",
  "/my-expenses": "/per-diem",
  "/quick-loans": "/loan-tracker",
};

// Every other page has no phone screen and is left out of the app.
const shown = (key: string) => key in PHONE_SCREENS;

// How each department is drawn: its picture, and one line on what is inside. The phone names the website's
// Company Forms entry after the one form it handles.
type Look = {
  icon: Parameters<typeof symbolProps>[0];
  detail: string;
  name?: string;
};
const LOOKS: Record<string, Look> = {
  "/": { icon: "chart.bar", detail: "Today's figures" },
  "/vault": { icon: "lock", detail: "Wallet, loans, advances" },
  "/quality-control": { icon: "checklist", detail: "Assess deliveries" },
  "/store": { icon: "storefront", detail: "Deliveries received" },
  "/quality-control?tab=sampling-orders": {
    icon: "tag",
    detail: "Samples for the lab",
  },
  "/eudr-documentation": { icon: "leaf", detail: "Traceable coffee" },
  "/milling": { icon: "gearshape", detail: "Hulling and payments" },
  "/procurement": { icon: "cart", detail: "Buying and follow-ups" },
  "/procurement-review": { icon: "doc.text", detail: "Requests to clear" },
  "/payment-tracker": { icon: "banknote", detail: "Balances still owed" },
  "/inventory": { icon: "shippingbox", detail: "Coffee in stock" },
  "/approvals": { icon: "checkmark.circle", detail: "Requests to decide" },
  "/admin/treasury": { icon: "building.columns", detail: "Company accounts" },
  "/suppliers": { icon: "person.2", detail: "Farmers and traders" },
  "/sales-marketing": {
    icon: "chart.line.uptrend.xyaxis",
    detail: "Sales and customers",
  },
  "/admin/lunch-allowances": {
    icon: "fork.knife",
    detail: "Lists and release",
  },
  "/my-expenses": {
    icon: "airplane",
    detail: "Hand in your form",
    name: "Per Diem",
  },
  "/apply-leave": { icon: "calendar", detail: "Ask for days off" },
  "/data-analyst": { icon: "arrow.up.arrow.down", detail: "Today's prices" },
  "/it-department": { icon: "wifi", detail: "Accounts and errors" },
  "/settings": { icon: "gear", detail: "Your profile" },
  "/christmas-gifts": { icon: "gift", detail: "2026 staff gifts" },
  "/quick-loans": { icon: "banknote", detail: "Loans and repayments", name: "Loan Tracker" },
};
const FALLBACK: Look = { icon: "square.grid.2x2", detail: "Open" };

type Section = GetStaffMenuOutput["sections"][number];
type Item = Section["items"][number];
type MenuState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; sections: Section[] };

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
        const sections = (await getStaffMenu()).sections.map((section) => ({
          ...section,
          items: section.items.filter((item) => shown(item.key)),
        }));
        setMenu({
          kind: "ready",
          sections: sections.filter((section) => section.items.length > 0),
        });
      } catch (error) {
        // An account disabled or signed out elsewhere goes back through the sign-in checks.
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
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

  const open = useCallback(
    (item: Item) => {
      setOpenFailed(null);
      const screen = PHONE_SCREENS[item.key] ?? null;
      if (screen)
        return router.push({ pathname: screen, params: { url: item.url } });
      setOpenFailed(`We could not open ${item.name}. Try again.`);
    },
    [router],
  );

  if (!ready) return <Redirect href="/" />;

  // Two tiles to a row.
  const sections =
    menu.kind === "ready"
      ? menu.sections.map((section) => ({
          ...section,
          data: section.items.reduce<Item[][]>(
            (rows, item, i) =>
              i % 2 === 0
                ? [...rows, [item]]
                : [...rows.slice(0, -1), [...(rows.at(-1) ?? []), item]],
            [],
          ),
        }))
      : [];
  const count =
    menu.kind === "ready"
      ? menu.sections.reduce((sum, section) => sum + section.items.length, 0)
      : 0;
  const banner = (
    <BrandBanner className="mb-group">
      <Text className="text-sm text-brand-gold">Great Agro Coffee</Text>
      <Text
        className="mt-inline font-display text-brand-cream"
        style={{ fontSize: 32, lineHeight: 40 }}
      >
        Departments
      </Text>
      <Text
        className="mt-stack text-sm text-brand-cream/80"
        style={{ maxWidth: 220 }}
      >
        {menu.kind === "ready"
          ? `${count} ${count === 1 ? "place" : "places"} you can open, by the work you do.`
          : "The work you can open from your phone."}
      </Text>
    </BrandBanner>
  );
  const header = (
    <View>
      {banner}
      {menu.kind === "loading" ? (
        <View
          accessibilityLabel="Loading departments"
          className="flex-row flex-wrap gap-item"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View
              key={i}
              style={{ flexGrow: 1, flexBasis: "45%" }}
              className="min-h-[124px] rounded-card bg-muted"
            />
          ))}
        </View>
      ) : null}
      {menu.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{menu.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {menu.kind === "ready" && count === 0 ? (
        <View className="rounded-card bg-card p-inset">
          <Text variant="caption">
            Your account has no departments in the app yet. Ask an administrator
            to give you access.
          </Text>
        </View>
      ) : null}
      {openFailed ? (
        <View className="mb-item rounded-card bg-card p-inset">
          <Text>{openFailed}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Departments",
          headerBackTitle: "Home",
        }}
      />
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.map((item) => item.key).join("|")}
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
          <View
            className={`mb-item flex-row items-center gap-stack ${section.title === sections[0]?.title ? "" : "mt-group"}`}
          >
            <View className="h-[18px] w-[4px] rounded-full bg-brand-gold" />
            <Text accessibilityRole="header" className="font-display text-xl">
              {section.title}
            </Text>
          </View>
        )}
        renderItem={({ item: row }) => (
          <View className="mb-item flex-row gap-item">
            {row.map((item) => {
              const look = LOOKS[item.key] ?? FALLBACK;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={look.name ?? item.name}
                  onPress={() => open(item)}
                  className="min-h-[124px] flex-1 rounded-card border border-border bg-card p-inset active:opacity-70"
                >
                  <View className="h-[48px] w-[48px] items-center justify-center rounded-full bg-primary/15">
                    <SymbolView
                      {...symbolProps(look.icon)}
                      size={24}
                      tintColor={colors.primary}
                    />
                  </View>
                  <Text className="mt-item font-body-semibold">
                    {look.name ?? item.name}
                  </Text>
                  <Text variant="caption" className="mt-inline">
                    {look.detail}
                  </Text>
                </Pressable>
              );
            })}
            {row.length === 1 ? <View className="flex-1" /> : null}
          </View>
        )}
      />
    </View>
  );
}
