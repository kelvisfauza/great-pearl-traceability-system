import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  listMillingCustomers,
  recordMillingHulling,
  recordMillingPayment,
  type ListMillingCustomersOutput,
} from "@/lib/api.gen";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { hullingCharge, parseKilograms, parseShillings, parseShillingsOrZero } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Customer = ListMillingCustomersOutput["customers"][number];
type Method = "Cash" | "Mobile Money" | "Bank Transfer";

// One form for the two things Milling staff record most: a hulling job, or a payment from a customer who owes.
export default function MillingRecordScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ kind?: string }>();
  const payment = params.kind === "payment";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Customer[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [kilograms, setKilograms] = useState("");
  const [rate, setRate] = useState("150");
  const [paid, setPaid] = useState("");
  const [method, setMethod] = useState<Method>("Cash");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const find = useCallback(
    async (text: string) => {
      const mine = ++request.current;
      setSearchFailed(false);
      try {
        const answer = await listMillingCustomers(text.trim() ? { search: text.trim() } : {});
        if (mine === request.current) setFound(answer.customers);
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        setSearchFailed(true);
      }
    },
    [recheckSession],
  );

  const first = useRef(true);
  useEffect(() => {
    if (!ready || customer) return;
    if (first.current) {
      first.current = false;
      void find(search);
      return;
    }
    const timer = setTimeout(() => void find(search), 350);
    return () => clearTimeout(timer);
  }, [customer, find, ready, search]);

  if (!ready) return <Redirect href="/" />;

  const kg = parseKilograms(kilograms);
  const ratePerKg = parseShillings(rate);
  const charge = kg !== null && ratePerKg !== null ? hullingCharge(kg, ratePerKg) : null;
  const paidNow = payment ? parseShillings(paid) : parseShillingsOrZero(paid);
  // A payment can only be recorded for someone who owes; hulling is for anyone.
  const choices = (found ?? []).filter((row) => !payment || row.balance > 0);

  const save = async () => {
    if (busy) return;
    if (!customer) return setProblem("Choose the customer first.");
    setBusy(true);
    setProblem(null);
    try {
      let answer;
      if (payment) {
        if (paidNow === null) return setProblem("Enter the amount paid in whole shillings.");
        answer = await recordMillingPayment({
          customerId: customer.id,
          amount: paidNow,
          method,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
      } else {
        if (kg === null) return setProblem("Enter the kilograms hulled.");
        if (ratePerKg === null) return setProblem("Enter the rate per kilogram.");
        if (paidNow === null) return setProblem("Enter the amount paid in whole shillings, or leave it empty.");
        answer = await recordMillingHulling({
          customerId: customer.id,
          kilograms: kg,
          ratePerKg,
          amountPaid: paidNow,
          seenTotal: hullingCharge(kg, ratePerKg),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
      }
      // Not saved: say why, and keep what was typed.
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 7000 });
      if (router.canGoBack()) router.back();
      else router.replace("/milling");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      setProblem(
        error instanceof ApiError && error.status === 403
          ? `Your account can view Milling but cannot record ${payment ? "payments" : "hulling"}.`
          : error instanceof ApiError && error.status === 404
            ? "That customer is no longer registered."
            : "We could not tell whether this was saved. Check the Milling list before entering it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen
        options={{ headerShown: true, title: payment ? "Record payment" : "Record hulling", headerBackTitle: "Milling" }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: (customer ? 0 : insets.bottom) + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {customer ? (
          <View className="gap-item">
            <View className="flex-row items-center gap-item rounded-card bg-card p-inset">
              <View className="flex-1">
                <Text className="font-body-semibold">{customer.name}</Text>
                <Text variant="caption" className="mt-inline">
                  {customer.balance > 0 ? `Owes ${ugx(customer.balance)}` : "Owes nothing"}
                  {customer.phone ? `, ${customer.phone}` : ""}
                </Text>
              </View>
              <Button
                variant="tinted"
                disabled={busy}
                onPress={() => {
                  setCustomer(null);
                  setProblem(null);
                }}
              >
                Change
              </Button>
            </View>

            {payment ? (
              <>
                <View>
                  <Text className="mb-stack font-body-medium">Amount paid</Text>
                  <Input
                    accessibilityLabel="Amount paid"
                    placeholder={`Up to ${ugx(customer.balance)}`}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={paid}
                    onChangeText={(text) => {
                      setPaid(text);
                      setProblem(null);
                    }}
                  />
                </View>
                <View>
                  <Text className="mb-stack font-body-medium">How it was paid</Text>
                  <Choice
                    label="How it was paid"
                    wrap
                    value={method}
                    onChange={setMethod}
                    options={[
                      { value: "Cash", label: "Cash" },
                      { value: "Mobile Money", label: "Mobile money" },
                      { value: "Bank Transfer", label: "Bank transfer" },
                    ]}
                  />
                </View>
              </>
            ) : (
              <>
                <View>
                  <Text className="mb-stack font-body-medium">Kilograms hulled</Text>
                  <Input
                    accessibilityLabel="Kilograms hulled"
                    placeholder="For example 500"
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={kilograms}
                    onChangeText={(text) => {
                      setKilograms(text);
                      setProblem(null);
                    }}
                  />
                </View>
                <View>
                  <Text className="mb-stack font-body-medium">Rate per kilogram</Text>
                  <Input
                    accessibilityLabel="Rate per kilogram"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={rate}
                    onChangeText={(text) => {
                      setRate(text);
                      setProblem(null);
                    }}
                  />
                </View>
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Charge for this hulling</Text>
                  <Text
                    accessibilityLabel={charge === null ? "Charge not worked out yet" : `Charge ${ugx(charge)}`}
                    className="mt-inline font-display text-foreground"
                    style={{ fontSize: 28, lineHeight: 36 }}
                  >
                    {charge === null ? "UGX —" : ugx(charge)}
                  </Text>
                  <Text variant="caption" className="mt-inline">
                    Under 20 kg the charge is a flat UGX 3,000.
                  </Text>
                </View>
                <View>
                  <Text className="mb-stack font-body-medium">Amount paid now</Text>
                  <Input
                    accessibilityLabel="Amount paid now"
                    placeholder="Leave empty if nothing was paid"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={paid}
                    onChangeText={(text) => {
                      setPaid(text);
                      setProblem(null);
                    }}
                  />
                  {charge !== null && paidNow !== null ? (
                    <Text variant="caption" className="mt-inline">
                      {paidNow >= charge ? "Nothing is added to what the customer owes." : `${ugx(charge - paidNow)} is added to what the customer owes.`}
                    </Text>
                  ) : null}
                </View>
              </>
            )}
            <View>
              <Text className="mb-stack font-body-medium">Notes</Text>
              <Input accessibilityLabel="Notes" placeholder="Optional" value={notes} onChangeText={setNotes} maxLength={500} />
            </View>
            <Text variant="caption">Saved with today's date under your name. Changing or deleting a record is done on the website.</Text>
          </View>
        ) : (
          <View>
            <Text className="mb-stack font-body-medium">{payment ? "Who paid?" : "Whose coffee was hulled?"}</Text>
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
            {found === null && !searchFailed ? (
              <View accessibilityLabel="Loading customers" className="gap-stack">
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} className="min-h-[56px] rounded-card bg-muted" />
                ))}
              </View>
            ) : null}
            {searchFailed ? (
              <View className="rounded-card bg-card p-inset">
                <Text>We could not load the customers. Check your connection and try again.</Text>
                <Button className="mt-item" onPress={() => void find(search)}>
                  Try again
                </Button>
              </View>
            ) : null}
            {found && choices.length === 0 ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">
                  {payment ? "No customer who owes matches" : search.trim() ? "Nothing matches that search" : "No customers yet"}
                </Text>
                <Text variant="caption" className="mt-inline">
                  {payment
                    ? "Payments are recorded for customers with a balance to pay."
                    : "Add the customer first, then record their hulling."}
                </Text>
                {payment ? null : (
                  <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => router.push("/milling-customer-new")}>
                    New customer
                  </Button>
                )}
              </View>
            ) : null}
            {choices.map((row, index) => (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={`Choose ${row.name}`}
                onPress={() => {
                  setCustomer(row);
                  setProblem(null);
                }}
                className={`min-h-[56px] flex-row items-center gap-item bg-card px-inset py-stack active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === choices.length - 1 ? "rounded-b-card" : ""}`}
              >
                <View className="flex-1">
                  <Text numberOfLines={1} className="font-body-medium">
                    {row.name}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {row.phone ?? "No phone number"}
                  </Text>
                </View>
                <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                  {row.balance > 0 ? `owes ${ugx(row.balance)}` : ""}
                </Text>
              </Pressable>
            ))}
            {found && choices.length > 0 ? (
              <Text variant="caption" className="mt-item">
                Up to 50 customers are listed, those owing the most first. Search to find another.
              </Text>
            ) : null}
          </View>
        )}
      </ScrollView>
      {customer ? (
        <PinnedBar
          label={payment ? (paidNow ? `Save payment of ${ugx(paidNow)}` : "Save payment") : charge === null ? "Save hulling" : `Save hulling, ${ugx(charge)}`}
          busy={busy}
          disabled={payment ? paidNow === null : charge === null}
          problem={problem}
          onPress={() => void save()}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}
