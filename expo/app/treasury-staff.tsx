import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listTreasuryStaff, type ListTreasuryStaffOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Person = ListTreasuryStaffOutput["staff"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; staff: Person[] };

export default function TreasuryStaffScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", staff: (await listTreasuryStaff()).staff });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load the staff list",
              "staff statements",
            ),
          });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const staff = state.kind === "ready" ? state.staff : null;
  const term = search.trim().toLowerCase();
  const shown = (staff ?? []).filter(
    (p) =>
      !term ||
      `${p.name} ${p.department ?? ""} ${p.walletAccount ?? ""}`
        .toLowerCase()
        .includes(term),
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
            title: "Staff statements",
            headerBackTitle: "Treasury",
          }}
        />
        <FlatList
          data={shown}
          keyExtractor={(row) => row.id}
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
          ListHeaderComponent={
            <View>
              {staff ? (
                <Input
                  accessibilityLabel="Search staff"
                  placeholder="Search name, department or wallet account"
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                  returnKeyType="search"
                  className="mb-item"
                />
              ) : null}
              {state.kind === "loading" ? (
                <View accessibilityLabel="Loading staff" className="gap-stack">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <View
                      key={i}
                      className="min-h-[64px] rounded-card bg-muted"
                    />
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
            </View>
          }
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            staff ? (
              <View className="rounded-card bg-card p-inset">
                <Text>
                  {term
                    ? "No staff member matches this search."
                    : "No staff records are saved yet."}
                </Text>
              </View>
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
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, open statement`}
              onPress={() =>
                router.push({
                  pathname: "/treasury-statement",
                  params: { staff: item.id },
                })
              }
              className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:opacity-70"
            >
              <View className="flex-1">
                <Text className="font-body-semibold">{item.name}</Text>
                <Text variant="caption">
                  {[
                    item.department,
                    item.walletAccount,
                    item.blocked ? "Blocked" : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "No department saved"}
                </Text>
              </View>
              <SymbolView
                {...symbolProps("chevron.right")}
                size={16}
                tintColor={colors.mutedForeground}
              />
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
