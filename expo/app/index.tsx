import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { brand, space } from "@/lib/theme";

export default function OpeningScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-brand-emerald">
      <StatusBar style="light" />
      <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
      <ScrollView
        contentContainerStyle={[
          readable,
          {
            flexGrow: 1,
            justifyContent: "space-between",
            paddingTop: insets.top + space.hero,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <View>
          <Text
            accessibilityRole="header"
            className="font-display text-brand-cream"
            style={{ fontSize: 48, lineHeight: 56, letterSpacing: -0.5 }}
          >
            Great Agro{"\n"}Coffee
          </Text>
          <Text className="mt-item text-sm text-brand-gold">A member of Hello YEDA COFFEE COMPANY LIMITED</Text>
        </View>

        <View className="mt-pause rounded-card bg-brand-cream/10 p-inset">
          <Text className="font-body-semibold text-brand-cream">Staff sign-in is being connected</Text>
          <Text className="mt-stack text-[15px] leading-[22px] text-brand-cream/80">
            You will sign in here with your existing Great Agro Coffee account and see the same wallet, approvals and
            records.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
