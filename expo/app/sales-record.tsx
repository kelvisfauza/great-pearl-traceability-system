import * as Crypto from "expo-crypto";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DayField } from "@/components/DayField";
import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getSaleForm, recordSale, type GetSaleFormOutput } from "@/lib/api.gen";
import { parseMoisture } from "@/lib/delivery-form";
import { ugandaDay } from "@/lib/delivery-form";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg as kgWords, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { discard, findKept, keep } from "@/lib/offline/outbox";
import { isOffline, loadSaved } from "@/lib/offline/saved";
import { parseKilograms, parseShillings } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; form: GetSaleFormOutput; savedAt: string | null };
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function SalesRecordScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  // The sale day, once one other than today is picked.
  // Opened from Kept on this phone: the sale as it was typed, under its own sending number.
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const [kept] = useState(() => {
    const item = draft ? findKept(draft) : null;
    return item?.kind === "sale" ? item : null;
  });
  const was = kept?.entry;
  // One id per filled form, so a sale sent twice is saved once.
  const opId = useRef(kept?.id ?? Crypto.randomUUID());
  const [picked, setPicked] = useState<string | null>(was?.date ?? null);
  const [customerId, setCustomerId] = useState<string | null>(was?.customerId ?? null);
  const [coffeeType, setCoffeeType] = useState<string | null>(was?.coffeeType ?? null);
  const [weight, setWeight] = useState(was ? String(was.kg) : "");
  const [price, setPrice] = useState(was ? String(was.unitPrice) : "");
  const [moisture, setMoisture] = useState(was?.moisture === undefined ? "" : String(was.moisture));
  const [truck, setTruck] = useState(was?.truck ?? "");
  const [driver, setDriver] = useState(was?.driver ?? "");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      // The customers and stock last loaded stay on the phone, so a sale can be entered with no connection.
      const answer = await loadSaved("sale-form", getSaleForm);
      setState({ kind: "ready", form: answer.data, savedAt: answer.savedAt });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "open the sale form", "Sales & Marketing") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const form = state.kind === "ready" ? state.form : null;
  const kilograms = parseKilograms(weight);
  const unitPrice = parseShillings(price);
  const total = kilograms !== null && unitPrice !== null ? Math.round(kilograms * unitPrice) : null;
  const stock = form?.coffee.find((row) => row.type === coffeeType) ?? null;
  const customer = form?.customers.find((row) => row.id === customerId) ?? null;
  const offline = state.kind === "ready" && state.savedAt !== null;
  // A saved copy can be days old: with no connection, today is read from the phone's clock.
  const today = form ? (offline ? ugandaDay(0) : form.today) : "";
  const date = picked ?? today;

  // What the form itself can tell is missing; the server checks everything again before it saves.
  const missing = (): string | null => {
    if (!customer) return "Choose the customer.";
    if (!stock) return "Choose the coffee sold.";
    if (kilograms === null) return "Enter the kilograms sold.";
    if (kilograms > stock.availableKg) return `Only ${kgWords(stock.availableKg)} of ${stock.type} is in stock.`;
    if (unitPrice === null) return "Enter the price per kilogram in whole shillings.";
    if (moisture.trim() && parseMoisture(moisture) === null) return "Enter the moisture as a percentage, or leave it empty.";
    if (!truck.trim()) return "Enter the truck's number plate.";
    if (!driver.trim()) return "Enter the driver's name.";
    return null;
  };

  const press = async () => {
    if (busy || !form) return;
    const gap = missing();
    if (gap) return setProblem(gap);
    if (!reviewing) {
      setProblem(null);
      return setReviewing(true);
    }
    if (!customer || !stock || kilograms === null || unitPrice === null || total === null) return;
    const reading = moisture.trim() ? parseMoisture(moisture) : null;
    const leave = () => (router.canGoBack() ? router.back() : router.replace("/sales"));
    /** No connection: the sale stays on this phone under its sending number and is sent later, once. */
    const keepOnPhone = () => {
      const stored = keep({
        id: opId.current,
        kind: "sale",
        state: "waiting",
        title: `${customer.name}, ${kgWords(kilograms)} of ${stock.type}`,
        detail: `${ugx(total)}, ${dayLabel(date)}, truck ${truck.trim()}`,
        createdAt: kept?.createdAt ?? new Date().toISOString(),
        message: null,
        entry: {
          date,
          customerId: customer.id,
          customerName: customer.name,
          coffeeType: stock.type,
          kg: kilograms,
          unitPrice,
          total,
          truck: truck.trim(),
          driver: driver.trim(),
          ...(reading !== null && reading > 0 ? { moisture: reading } : {}),
        },
      });
      if (!stored) return setProblem("We could not keep the sale on this phone. Check your connection and try again.");
      success();
      toast.show({ message: "Kept on this phone. Stock is taken off when the sale is sent.", duration: 7000 });
      leave();
    };
    if (offline) return keepOnPhone();
    setBusy(true);
    setProblem(null);
    try {
      const answer = await recordSale({
        opId: opId.current,
        date,
        customerId: customer.id,
        coffeeType: stock.type,
        kg: kilograms,
        unitPrice,
        total,
        truck: truck.trim(),
        driver: driver.trim(),
        ...(reading !== null && reading > 0 ? { moisture: reading } : {}),
      });
      if (!answer.ok) {
        setReviewing(false);
        return setProblem(answer.message);
      }
      discard(opId.current);
      success();
      toast.show({ message: answer.message, duration: 7000 });
      leave();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      // Nothing answered: it is kept and sent later under the same number, so it cannot be saved twice.
      if (isOffline(error)) return keepOnPhone();
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot record sales."
          : "We could not tell whether the sale was saved. Check the sales list before saving it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, input: React.ReactNode, hint?: string) => (
    <View>
      <Text className="mb-stack font-body-medium">{label}</Text>
      {input}
      {hint ? (
        <Text variant="caption" className="mt-inline">
          {hint}
        </Text>
      ) : null}
    </View>
  );
  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };
  const row = (label: string, value: string) => (
    <View className="mt-stack flex-row items-start gap-item">
      <Text variant="caption" className="flex-1">
        {label}
      </Text>
      <Text className="flex-1 text-right" style={tabular}>
        {value}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: reviewing ? "Check the sale" : "Record a sale", headerBackTitle: "Sales" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading the sale form" className="gap-item">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} className="min-h-[72px] rounded-card bg-muted" />
            ))}
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            <Button className="mt-item" onPress={() => void load()}>
              Try again
            </Button>
          </View>
        ) : null}
        {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
        {form && form.customers.length === 0 ? (
          <View className="rounded-card bg-card p-inset">
            <Text>No customers are saved yet. Add the buyer first, then record the sale.</Text>
            <Button className="mt-item min-h-[48px]" onPress={() => router.push("/sales-customer-new")}>
              Add a customer
            </Button>
          </View>
        ) : null}
        {form && form.customers.length > 0 && form.coffee.length === 0 ? (
          <View className="rounded-card bg-card p-inset">
            <Text>There is no coffee in store stock to sell right now.</Text>
          </View>
        ) : null}
        {form && form.customers.length > 0 && form.coffee.length > 0 && !reviewing ? (
          <View className="gap-item">
            {field(
              "Sale day",
              <DayField
                label="Sale day"
                value={date}
                today={today}
                onChange={(value) => {
                  setPicked(value);
                  setProblem(null);
                }}
              />,
            )}
            {field(
              "Customer",
              <Choice label="Customer" wrap value={customerId} onChange={(value) => { setCustomerId(value); setProblem(null); }} options={form.customers.map((c) => ({ value: c.id, label: c.name }))} />,
            )}
            {field(
              "Coffee",
              <Choice label="Coffee" wrap value={coffeeType} onChange={(value) => { setCoffeeType(value); setProblem(null); }} options={form.coffee.map((c) => ({ value: c.type, label: c.type }))} />,
              stock ? `${kgWords(stock.availableKg)} in stock` : undefined,
            )}
            {field("Kilograms sold", <Input accessibilityLabel="Kilograms sold" keyboardType="decimal-pad" inputMode="decimal" value={weight} onChangeText={typing(setWeight)} />)}
            {field(
              "Price per kilogram",
              <Input accessibilityLabel="Price per kilogram" placeholder="UGX" keyboardType="number-pad" inputMode="numeric" value={price} onChangeText={typing(setPrice)} />,
              total === null ? undefined : `Total ${ugx(total)}`,
            )}
            {field("Moisture %", <Input accessibilityLabel="Moisture" placeholder="Optional" keyboardType="decimal-pad" inputMode="decimal" value={moisture} onChangeText={typing(setMoisture)} />)}
            {field("Truck", <Input accessibilityLabel="Truck" placeholder="Number plate" autoCapitalize="characters" value={truck} onChangeText={typing(setTruck)} />)}
            {field("Driver", <Input accessibilityLabel="Driver" placeholder="Name and phone number" autoCapitalize="words" value={driver} onChangeText={typing(setDriver)} />)}
          </View>
        ) : null}
        {form && reviewing && customer && stock && kilograms !== null && unitPrice !== null && total !== null ? (
          <View>
            <Text variant="caption">Sale to {customer.name}</Text>
            <Text className="mt-inline font-display text-foreground" adjustsFontSizeToFit numberOfLines={1} style={[tabular, { fontSize: 44, lineHeight: 54 }]}>
              {ugx(total)}
            </Text>
            <View className="mt-item rounded-card bg-card p-inset">
              {row("Coffee", `${kgWords(kilograms)} of ${stock.type}`)}
              {row("Price per kilogram", ugx(unitPrice))}
              {row("Sale day", dayLabel(date))}
              {moisture.trim() ? row("Moisture", `${moisture.trim().replace(/%$/, "")}%`) : null}
              {row("Truck", truck.trim())}
              {row("Driver", driver.trim())}
            </View>
            <Text className="mt-item">
              {offline
                ? `No connection. The sale is kept on this phone and sent when the connection returns; ${kgWords(kilograms)} of ${stock.type} is taken off store stock then.`
                : `Saving takes ${kgWords(kilograms)} of ${stock.type} off store stock straight away. Only an administrator can remove a saved sale.`}
            </Text>
            <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => setReviewing(false)}>
              Change something
            </Button>
          </View>
        ) : null}
      </ScrollView>
      {form && form.customers.length > 0 && form.coffee.length > 0 ? (
        <PinnedBar label={reviewing ? (offline ? "Keep on this phone" : "Save sale") : "Check the sale"} busy={busy} problem={problem} onPress={() => void press()} />
      ) : null}
    </KeyboardAvoidingView>
  );
}
