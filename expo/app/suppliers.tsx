import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listSuppliers, type ListSuppliersOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { filterNamed, mergeNamed } from "@/lib/offline/rules";
import { isOffline, readSaved, writeSaved } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Supplier = ListSuppliersOutput["suppliers"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; list: ListSuppliersOutput; savedAt: string | null };

export default function SuppliersScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        const list = await listSuppliers(text.trim() ? { search: text.trim() } : {});
        // A slower answer to an earlier search never replaces a newer one.
        // Every supplier this phone has listed stays on it, so they can be looked up with no connection.
        const saved = await readSaved<Supplier[]>("suppliers-seen");
        void writeSaved("suppliers-seen", mergeNamed(saved?.data ?? [], list.suppliers));
        if (mine === request.current) setState({ kind: "ready", list, savedAt: null });
      } catch (error) {
        if (mine !== request.current) return;
        if (signedOut(error)) return void recheckSession();
        const saved = isOffline(error) ? await readSaved<Supplier[]>("suppliers-seen") : null;
        if (mine !== request.current) return;
        if (saved && saved.data.length > 0) {
          const typed = text.trim().toLowerCase();
          // The saved copy is searched as the system searches: name, code or phone number.
          const match = typed
            ? saved.data.filter((row) => [row.name, row.code, row.phone].some((part) => (part ?? "").toLowerCase().includes(typed)))
            : filterNamed(saved.data, "", 600);
          return setState({ kind: "ready", list: { total: saved.data.length, suppliers: match.slice(0, 100) }, savedAt: saved.at });
        }
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the suppliers", "Suppliers") });
      }
    },
    [recheckSession],
  );

  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      void load(search, false);
      return;
    }
    const timer = setTimeout(() => void load(search, true), 350);
    return () => clearTimeout(timer);
  }, [load, ready, search]);

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      // Returning from a supplier shows an edit made there.
      if (visited.current) void load(search, true);
      visited.current = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const list = state.kind === "ready" ? state.list : null;

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      {list ? (
        <Text variant="caption" className="mb-item">
          {state.kind === "ready" && state.savedAt
            ? `${list.total.toLocaleString("en-US")} suppliers this phone has listed before`
            : `${list.total.toLocaleString("en-US")} suppliers on record`}
        </Text>
      ) : null}
      <Input
        accessibilityLabel="Search suppliers"
        placeholder="Search name, code or phone"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading suppliers" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[64px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(search, false)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Suppliers", headerBackTitle: "Back" }} />
        <FlatList
          data={list?.suppliers ?? []}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(search, true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            list ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">No supplier matches that search</Text>
                <Text variant="caption" className="mt-inline">
                  Try part of the name, the supplier code or the phone number.
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            list && list.suppliers.length === 100 ? (
              <Text variant="caption" className="mt-item">
                The first 100 are listed. Search to find the others.
              </Text>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
          renderItem={({ item }) => <SupplierRow supplier={item} onPress={() => router.push({ pathname: "/supplier", params: { id: item.id } })} />}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function SupplierRow({ supplier, onPress }: { supplier: Supplier; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${supplier.name}, ${supplier.code}`}
      onPress={onPress}
      className="min-h-[64px] justify-center rounded-card bg-card px-inset py-item active:opacity-70"
    >
      <Text className="font-body-semibold">{supplier.name}</Text>
      <Text variant="caption">{[supplier.code, supplier.origin, supplier.phone].filter(Boolean).join(", ")}</Text>
    </Pressable>
  );
}
