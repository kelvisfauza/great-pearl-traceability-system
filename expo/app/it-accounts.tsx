import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listItAccounts, type ListItAccountsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Account = ListItAccountsOutput["accounts"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; accounts: Account[] };

export default function ItAccountsScreen() {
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
        setState({ kind: "ready", accounts: (await listItAccounts()).accounts });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the accounts", "user accounts") });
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
      // Returning from an account shows a change made there.
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const all = state.kind === "ready" ? state.accounts : null;
  const term = search.trim().toLowerCase();
  const shown = (all ?? []).filter((a) => !term || [a.name, a.email, a.department ?? "", a.role].some((value) => value.toLowerCase().includes(term)));

  const header = (
    <View>
      <Input accessibilityLabel="Search accounts" placeholder="Search name, email or department" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" className="mb-item" />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading accounts" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[64px] rounded-card bg-muted" />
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
      {all ? (
        <Text variant="caption" className="mb-item">
          {all.length} accounts, {all.filter((a) => a.disabled).length} disabled
        </Text>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "User accounts", headerBackTitle: "IT" }} />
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
          ListHeaderComponent={header}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            all ? (
              <View className="rounded-card bg-card p-inset">
                <Text>No account matches that search.</Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.disabled ? "disabled" : item.active ? "active" : "not active"}`} onPress={() => router.push({ pathname: "/it-account", params: { id: item.id } })} className="min-h-[64px] rounded-card bg-card p-inset active:bg-secondary">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">
                  {item.name}
                  {item.isSelf ? " (you)" : ""}
                </Text>
                <Text className={item.disabled ? "font-body-semibold text-destructive" : "text-muted-foreground"}>{item.disabled ? "Disabled" : item.active ? "Active" : "Not active"}</Text>
              </View>
              <Text variant="caption">{[item.role, item.department, item.canSignIn ? null : "No sign-in yet"].filter(Boolean).join(" · ")}</Text>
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
