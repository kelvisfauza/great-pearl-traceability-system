import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


import { SavedNote } from "@/components/offline/SavedNote";
import { loadSaved } from "@/lib/offline/saved";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  ApiError,
  getMillingDesk,
  getMillingRights,
  listMillingCustomers,
  type GetMillingDeskOutput,
  type GetMillingRightsOutput,
  type ListMillingCustomersOutput,
} from "@/lib/api.gen";
import { kg, monthLabel, shortDay, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type Job = GetMillingDeskOutput["recent"][number];
type Customer = ListMillingCustomersOutput["customers"][number];
type Row = { key: string; job: Job } | { key: string; customer: Customer };
type Tab = "hulling" | "customers";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetMillingDeskOutput };

export default function MillingScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [rights, setRights] = useState<GetMillingRightsOutput | null>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("hulling");
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [customersFailed, setCustomersFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Set when what is shown is the copy this phone saved, because nothing answered.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        const answer = await loadSaved("milling-desk", getMillingDesk);
        setSavedAt(answer.savedAt);
        setState({ kind: "ready", desk: answer.data });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Milling."
              : error instanceof BackendUnavailableError
                ? "Milling is not available here."
                : "We could not load Milling. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  const loadCustomers = useCallback(
    async (text: string) => {
      const mine = ++request.current;
      setCustomersFailed(false);
      try {
        const found = await listMillingCustomers(text.trim() ? { search: text.trim() } : {});
        // A slower answer to an earlier search never replaces a newer one.
        if (mine === request.current) setCustomers(found.customers);
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        setCustomersFailed(true);
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (!ready) return;
    void load(false);
    // The record buttons appear only for staff the saved records will accept; a failed read shows none.
    // The last answer is kept, so the record buttons are still there with no connection.
    loadSaved("milling-rights", getMillingRights)
      .then((answer) => setRights(answer.data))
      .catch(() => undefined);
  }, [load, ready]);

  // Customers are read when their list is first opened, then a moment after each change to the search.
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || tab !== "customers") return;
    if (!opened.current) {
      opened.current = true;
      void loadCustomers(search);
      return;
    }
    const timer = setTimeout(() => void loadCustomers(search), 350);
    return () => clearTimeout(timer);
  }, [loadCustomers, ready, search, tab]);

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      // Coming back from a record form: the figures and the customers are read again.
      if (visited.current) {
        void load(true);
        if (opened.current) void loadCustomers(search);
      }
      visited.current = true;
      // Only returning to the screen reads again; typing is handled above.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, loadCustomers, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const rows: Row[] = !desk
    ? []
    : tab === "hulling"
      ? desk.recent.map((job) => ({ key: job.id, job }))
      : (customers ?? []).map((customer) => ({ key: customer.id, customer }));
  const waitingForCustomers = tab === "customers" && customers === null && !customersFailed;
  const empty =
    tab === "hulling"
      ? { title: "No hulling recorded yet", detail: "Hulling records appear here as they are saved." }
      : search.trim()
        ? { title: "Nothing matches that search", detail: "Try the customer's name or phone number." }
        : { title: "No customers yet", detail: "Customers appear here as they are added." };

  const figures: [string, string][] = desk
    ? [
        ["Charged", ugx(desk.month.charged)],
        ["Cash received", ugx(desk.month.cashReceived)],
        ["Unpaid this month", ugx(desk.month.unpaid)],
        ...(desk.month.expenses === null ? [] : ([["Expenses", ugx(desk.month.expenses)]] as [string, string][])),
        ...(desk.month.net === null ? [] : ([["Left after expenses", ugx(desk.month.net)]] as [string, string][])),
      ]
    : [];

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={savedAt} /> : null}
      {desk ? (
        <View className="mb-group">
          <Text variant="caption">Hulled in {monthLabel(desk.monthStart)}</Text>
          <Text
            accessibilityLabel={`Hulled in ${monthLabel(desk.monthStart)} ${kg(desk.month.kilograms)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {kg(desk.month.kilograms)}
          </Text>
          <Text variant="caption" className="mt-inline">
            {desk.month.jobs} {desk.month.jobs === 1 ? "hulling record" : "hulling records"} this month
          </Text>
        </View>
      ) : null}
      {desk ? (
        <View className="mb-group rounded-card bg-card px-inset">
          {figures.map(([label, value], index) => (
            <View
              key={label}
              className={`min-h-[44px] flex-row items-center gap-item py-stack ${index === 0 ? "" : "border-t-hairline border-border"}`}
            >
              <Text className="flex-1">{label}</Text>
              <Text className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
                {value}
              </Text>
            </View>
          ))}
          <View className="min-h-[44px] flex-row items-center gap-item border-t-hairline border-border py-stack">
            <View className="flex-1">
              <Text>Customers owe</Text>
              <Text variant="caption">
                {desk.customers.owing} of {desk.customers.total} customers
              </Text>
            </View>
            <Text className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
              {ugx(desk.customers.owed)}
            </Text>
          </View>
        </View>
      ) : null}
      {desk && rights && (rights.canRecord || rights.canRecordPayments) ? (
        <View className="mb-group gap-stack">
          {rights.canRecord ? (
            <Button className="min-h-[48px]" onPress={() => router.push({ pathname: "/milling-record", params: { kind: "hulling" } })}>
              Record hulling
            </Button>
          ) : null}
          <View className="flex-row gap-stack">
            {rights.canRecordPayments ? (
              <Button
                variant="tinted"
                className="min-h-[48px] flex-1"
                onPress={() => router.push({ pathname: "/milling-record", params: { kind: "payment" } })}
              >
                Record payment
              </Button>
            ) : null}
            {rights.canRecord ? (
              <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => router.push("/milling-customer-new")}>
                New customer
              </Button>
            ) : null}
          </View>
        </View>
      ) : null}
      {desk ? (
        <View className="mb-item">
          <Choice
            label="What to show"
            value={tab}
            onChange={setTab}
            options={[
              { value: "hulling", label: "Hulling" },
              { value: "customers", label: `Customers (${desk.customers.total})` },
            ]}
          />
        </View>
      ) : null}
      {desk && tab === "customers" ? (
        <Input
          accessibilityLabel="Search customers"
          placeholder="Search name or phone number"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="mb-item"
        />
      ) : null}
      {state.kind === "loading" || waitingForCustomers ? (
        <View accessibilityLabel="Loading Milling" className="gap-stack">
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
      {desk && tab === "customers" && customersFailed ? (
        <View className="rounded-card bg-card p-inset">
          <Text>We could not load the customers. Check your connection and try again.</Text>
          <Button className="mt-item" onPress={() => void loadCustomers(search)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  const corners = (index: number) =>
    `${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === rows.length - 1 ? "rounded-b-card" : ""}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Milling", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void Promise.all([load(true), tab === "customers" ? loadCustomers(search) : Promise.resolve()]).finally(() =>
                  setRefreshing(false),
                );
              }}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            desk && !waitingForCustomers && !(tab === "customers" && customersFailed) ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{empty.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {empty.detail}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            desk ? (
              <View className="mt-group">
                <Text variant="caption">
                  {tab === "hulling"
                    ? "The 50 newest hulling records are listed. "
                    : "Up to 50 customers are listed, those owing the most first. Search to find another. "}
                  Mobile-money collection, expenses, changing a record and reports are on the website.
                </Text>
                {url ? (
                  <Button
                    variant="tinted"
                    className="mt-item min-h-[48px]"
                    onPress={() =>
                      void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(
                        () => undefined,
                      )
                    }
                  >
                    Open Milling on the website
                  </Button>
                ) : null}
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
          renderItem={({ item, index }) =>
            "job" in item ? (
              <View
                accessible
                accessibilityLabel={`${item.job.customer}, ${kg(item.job.kilograms)}, ${ugx(item.job.total)}`}
                className={`min-h-[64px] flex-row items-center gap-item bg-card px-inset py-item ${corners(index)}`}
              >
                <View className="flex-1">
                  <Text numberOfLines={1} className="font-body-medium">
                    {item.job.customer}
                  </Text>
                  <Text variant="caption" numberOfLines={1} className="mt-inline" style={{ fontVariant: ["tabular-nums"] }}>
                    {shortDay(item.job.date)}, {kg(item.job.kilograms)} at {ugx(item.job.ratePerKg)}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                    {ugx(item.job.total)}
                  </Text>
                  <Text
                    variant="caption"
                    className={item.job.balance > 0 ? "text-destructive" : undefined}
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {item.job.balance > 0 ? `${ugx(item.job.balance)} unpaid` : "Paid"}
                  </Text>
                </View>
              </View>
            ) : (
              <CustomerRow customer={item.customer} className={corners(index)} />
            )
          }
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function CustomerRow({ customer, className }: { customer: Customer; className: string }) {
  const phone = customer.phone;
  const body = (
    <>
      <View className="flex-1">
        <Text numberOfLines={1} className="font-body-medium">
          {customer.name}
        </Text>
        <Text variant="caption" numberOfLines={1} className="mt-inline">
          {[phone ?? "No phone number", customer.active ? null : "Not active", phone ? "Tap to call" : null]
            .filter(Boolean)
            .join(", ")}
        </Text>
      </View>
      <View className="items-end">
        <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
          {ugx(customer.balance)}
        </Text>
        <Text variant="caption">{customer.balance > 0 ? "owes" : "balance"}</Text>
      </View>
    </>
  );
  const row = `min-h-[64px] flex-row items-center gap-item bg-card px-inset py-item ${className}`;
  if (!phone) return <View className={row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Call ${customer.name}, owes ${ugx(customer.balance)}`}
      onPress={() => void Linking.openURL(`tel:${phone.replace(/[^0-9+]/g, "")}`).catch(() => undefined)}
      className={`${row} active:bg-secondary`}
    >
      {body}
    </Pressable>
  );
}
