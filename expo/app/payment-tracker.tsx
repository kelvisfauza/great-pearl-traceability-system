import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, getPaymentTracker, type GetPaymentTrackerOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { pickPart } from "@/lib/pay-part";
import { useStaffSession } from "@/lib/staff-session";
import { brand, space, useThemeColors } from "@/lib/theme";

type Payment = GetPaymentTrackerOutput["payments"][number];
type Show = "open" | "paid" | "all";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; tracker: GetPaymentTrackerOutput };

export default function PaymentTrackerScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [show, setShow] = useState<Show>("open");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (which: Show, text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        const tracker = await getPaymentTracker(text.trim() ? { show: which, search: text.trim() } : { show: which });
        // A slower answer to an earlier choice or search never replaces a newer one.
        if (mine !== request.current) return;
        setState({ kind: "ready", tracker });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to the Payment Tracker."
              : error instanceof BackendUnavailableError
                ? "The Payment Tracker is not available here."
                : "We could not load the Payment Tracker. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  // The first read and a change of list are immediate; typing waits a moment.
  const last = useRef<Show | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (last.current !== show) {
      const first = last.current === null;
      last.current = show;
      void load(show, search, !first);
      return;
    }
    const timer = setTimeout(() => void load(show, search, true), 350);
    return () => clearTimeout(timer);
  }, [load, ready, search, show]);

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (visited.current) void load(show, search, true);
      visited.current = true;
      // Only returning to the screen reads again; choosing and typing are handled above.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const tracker = state.kind === "ready" ? state.tracker : null;
  const rows: Payment[] = tracker?.payments ?? [];
  const empty = search.trim()
    ? { title: "Nothing matches that search", detail: "Try the payee's name or the payment's title." }
    : show === "open"
      ? { title: "No balance is waiting to be paid", detail: "Payments paid in part appear here until Finance pays the rest." }
      : { title: "Nothing here yet", detail: "Payments paid in parts appear here once Finance records them." };

  const header = (
    <View>
      {tracker ? (
        <View className="mb-group">
          <Text variant="caption">Balance still owed</Text>
          <Text
            accessibilityLabel={`Balance still owed ${ugx(tracker.outstanding)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {ugx(tracker.outstanding)}
          </Text>
          <Text variant="caption" className="mt-inline">
            On {tracker.openCount} {tracker.openCount === 1 ? "payment" : "payments"} paid in part
          </Text>
        </View>
      ) : null}
      {tracker ? (
        <View className="mb-item">
          <Choice
            label="Which payments"
            value={show}
            onChange={setShow}
            options={[
              { value: "open", label: `Owed (${tracker.openCount})` },
              { value: "paid", label: `Paid (${tracker.paidCount})` },
              { value: "all", label: "All" },
            ]}
          />
        </View>
      ) : null}
      <Input
        accessibilityLabel="Search payments"
        placeholder="Search name or payment"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the Payment Tracker" className="gap-item">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[148px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(show, search, false)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Payment Tracker", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(show, search, true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            tracker ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{empty.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {empty.detail}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            tracker ? (
              <View className="mt-group">
                <Text variant="caption">
                  The newest 300 payments are listed. Finance can pay a balance from here; everyone else follows it.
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
                    Open the Payment Tracker on the website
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
          renderItem={({ item }) => <PaymentCard payment={item} />}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function PaymentCard({ payment }: { payment: Payment }) {
  const router = useRouter();
  const percent = Math.round(payment.paidPercent);
  const pay = payment.pay;
  return (
    <View accessibilityLabel={`${payment.payee}, ${payment.title}, ${payment.state}, balance ${ugx(payment.balance)}`} className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <View className="flex-1">
          <Text className="font-body-semibold">{payment.payee}</Text>
          <Text variant="caption" className="mt-inline">
            {payment.title}
          </Text>
          <Text variant="caption">
            {payment.kind}, {payment.state}
          </Text>
        </View>
        <View className="items-end">
          <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
            {ugx(payment.balance)}
          </Text>
          <Text variant="caption">{payment.fullyPaid ? "balance" : "left"}</Text>
        </View>
      </View>
      <View className="mt-item h-[6px] overflow-hidden rounded-full bg-muted">
        <View className="h-[6px] rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </View>
      <Text variant="caption" className="mt-stack" style={{ fontVariant: ["tabular-nums"] }}>
        Paid {ugx(payment.paid)} of {ugx(payment.total)}
      </Text>
      <View className="mt-item gap-stack">
        <Text variant="caption">
          Approved by Admin{payment.approvedBy ? ` (${payment.approvedBy})` : ""}, sent to Finance
        </Text>
        {payment.stages.map((stage) => (
          <View key={stage.id}>
            <Text style={{ fontVariant: ["tabular-nums"] }}>
              {stage.label}: {ugx(stage.amount)} by {stage.method}
            </Text>
            <Text variant="caption">
              {[stage.paidBy, ugandaTime(stage.at), stage.reference ? `ref ${stage.reference}` : null]
                .filter(Boolean)
                .join(", ")}
            </Text>
            <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
              Balance left {ugx(stage.balanceAfter)}
            </Text>
          </View>
        ))}
        {payment.balanceOwed && !pay ? (
          <Text variant="caption">Waiting for Finance to pay the remaining {ugx(payment.balance)}</Text>
        ) : null}
        {pay ? (
          <Button
            className="mt-stack min-h-[48px]"
            accessibilityLabel={`Pay the balance of ${ugx(payment.balance)} to ${payment.payee}`}
            onPress={() => {
              pickPart({ ref: pay.ref, payee: payment.payee, title: payment.title, total: payment.total, paid: payment.paid, balance: payment.balance, methods: pay.methods, phone: null, hasSavedPhone: pay.hasPhone, canChangePhone: true });
              router.push("/part-payment");
            }}
          >
            Pay balance
          </Button>
        ) : null}
      </View>
    </View>
  );
}
