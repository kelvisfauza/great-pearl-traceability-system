import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { brand, space } from "@/lib/theme";

/** The emerald ground and wordmark shared by the sign-in and verification screens. */
export function AuthShell({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-brand-emerald">
        <StatusBar style="light" />
        <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            {
              flexGrow: 1,
              paddingTop: insets.top + space.pause,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            className="font-display text-brand-cream"
            style={{ fontSize: 40, lineHeight: 46, letterSpacing: -0.5 }}
          >
            Great Agro{"\n"}Coffee
          </Text>
          <Text className="mt-stack text-sm text-brand-gold">A member of Hello YEDA COFFEE COMPANY LIMITED</Text>
          <View className="mt-group rounded-card bg-card p-margin">{children}</View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
