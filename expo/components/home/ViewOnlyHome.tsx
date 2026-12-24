import { useRouter, type Href } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { useStaffSession, type Staff } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const SCREENS: { label: string; detail: string; icon: Parameters<typeof symbolProps>[0]; href: Href }[] = [
  { label: "Dashboard", detail: "Coffee bought today, this week and this month", icon: "chart.bar", href: "/dashboard" },
  { label: "Inventory", detail: "Coffee in stock, batch by batch", icon: "shippingbox", href: "/inventory" },
  { label: "Quality Control", detail: "Deliveries waiting and assessed", icon: "checklist", href: "/quality" },
  { label: "Store", detail: "Deliveries received", icon: "storefront", href: "/store" },
];

/** Home for a view-only sign-in: the four screens it may look at, and nothing that saves, pays or messages. */
export function ViewOnlyHome({ staff }: { staff: Staff }) {
  const { signOut } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={[
        readable,
        {
          paddingTop: insets.top + space.margin,
          paddingBottom: insets.bottom + space.group,
          paddingLeft: insets.left + space.margin,
          paddingRight: insets.right + space.margin,
        },
      ]}
    >
      <Text variant="caption">Great Agro Coffee</Text>
      <Text
        accessibilityRole="header"
        className="mt-inline font-display text-foreground"
        style={{ fontSize: 32, lineHeight: 38 }}
      >
        Hello, {staff.name}
      </Text>
      <Text variant="caption" className="mt-stack">
        This sign-in can look at the coffee records below. It cannot add or change anything.
      </Text>

      <View className="mt-group rounded-card bg-card px-inset">
        {SCREENS.map((screen, index) => (
          <Pressable
            key={screen.label}
            accessibilityRole="button"
            accessibilityLabel={screen.label}
            onPress={() => router.push(screen.href)}
            className={`min-h-[68px] flex-row items-center gap-item py-item active:opacity-70 ${index > 0 ? "border-t-hairline border-border" : ""}`}
          >
            <SymbolView {...symbolProps(screen.icon)} size={24} tintColor={colors.primary} />
            <View className="flex-1">
              <Text className="font-body-semibold">{screen.label}</Text>
              <Text variant="caption" className="mt-inline">
                {screen.detail}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
          </Pressable>
        ))}
      </View>

      <View className="mt-group">
        <Text variant="caption" className="mb-item">
          Signed in as {staff.email}
        </Text>
        <Button variant="tinted" onPress={() => void signOut()}>
          Sign out
        </Button>
        <Text variant="caption" className="mt-group text-center">
          A member of YEDA COFFEE COMPANY LIMITED
        </Text>
      </View>
    </ScrollView>
  );
}
