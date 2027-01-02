import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { PriceBoard } from "@/components/ui/PriceBoard";
import { Text } from "@/components/ui/Text";
import { getTodayPrices, type GetTodayPricesOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { loadSaved } from "@/lib/offline/saved";
import { space, useThemeColors } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; prices: GetTodayPricesOutput; savedAt: string | null };

// Today's buying prices, open from the sign-in screen without signing in.
export default function TodayPricesScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (quiet: boolean) => {
    if (!quiet) setState({ kind: "loading" });
    try {
      // Shared by everyone on this phone: the prices are open without signing in.
      const answer = await loadSaved("today-prices", getTodayPrices, true);
      setState({ kind: "ready", prices: answer.data, savedAt: answer.savedAt });
    } catch {
      if (!quiet) setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Today's prices", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group }]}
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
      >
        <Text accessibilityRole="header" variant="subtitle">
          Great Agro Coffee buying prices
        </Text>
        <View className="mt-item">
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading today's prices" className="gap-stack">
              <View className="min-h-[110px] rounded-card bg-muted" />
              <View className="min-h-[160px] rounded-card bg-muted" />
            </View>
          ) : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>We could not load today's prices. Check your connection and try again.</Text>
              <Button className="mt-item" onPress={() => void load(false)}>
                Try again
              </Button>
            </View>
          ) : null}
          {state.kind === "ready" ? (
            <>
              <SavedNote at={state.savedAt} />
              <PriceBoard prices={state.prices} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
