import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listSalesCustomers, type ListSalesCustomersOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg } from "@/lib/format";
import { readable } from "@/lib/layout";
import { loadSaved } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Customer = ListSalesCustomersOutput["customers"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; customers: Customer[]; savedAt: string | null };

export default function SalesCustomersScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        const answer = await loadSaved("sales-customers", listSalesCustomers);
        setState({ kind: "ready", customers: answer.data.customers, savedAt: answer.savedAt });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the customers", "Sales & Marketing") });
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
      // Returning from the new-customer form shows the customer just added.
      if (ready && visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const customers = state.kind === "ready" ? state.customers : null;

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      <Button className="mb-item min-h-[52px]" onPress={() => router.push("/sales-customer-new")}>
        Add a customer
      </Button>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading customers" className="gap-item">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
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
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Customers", headerBackTitle: "Sales" }} />
      <FlatList
        data={customers ?? []}
        keyExtractor={(row) => row.id}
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
          customers ? (
            <View className="rounded-card bg-card p-inset">
              <Text>No customers are saved yet. Add the first buyer above.</Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item }) => <CustomerCard customer={item} />}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function CustomerCard({ customer }: { customer: Customer }) {
  return (
    <View accessible className="rounded-card bg-card p-inset">
      <Text className="font-body-semibold">{customer.name}</Text>
      <Text variant="caption" className="mt-inline">
        {customer.country}
        {customer.active ? "" : ", not active"}
      </Text>
      <Text className="mt-stack" style={{ fontVariant: ["tabular-nums"] }}>
        {customer.sales === 0
          ? "No sales saved under this name"
          : `${kg(customer.kg)} in ${customer.sales.toLocaleString("en-US")} ${customer.sales === 1 ? "sale" : "sales"}${customer.lastSale ? `, last on ${dayLabel(customer.lastSale)}` : ""}`}
      </Text>
      {customer.phone || customer.email ? (
        <Text variant="caption" className="mt-inline">
          {[customer.phone, customer.email].filter(Boolean).join(", ")}
        </Text>
      ) : null}
    </View>
  );
}
