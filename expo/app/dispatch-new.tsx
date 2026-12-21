import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native/Toggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, recordDispatch } from "@/lib/api.gen";
import { signedOut } from "@/lib/failure";
import { dayLabel, kg } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { dayText } from "@/lib/leave-form";
import { parseKilograms } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

const ugandaToday = () =>
  new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const validDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) &&
  new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

export default function DispatchNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [date, setDate] = useState(ugandaToday);
  const [vehicle, setVehicle] = useState("");
  const [driver, setDriver] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [buyer, setBuyer] = useState("");
  const [coffeeType, setCoffeeType] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [seals, setSeals] = useState("");
  const [batches, setBatches] = useState("");
  const [bags, setBags] = useState("");
  const [weight, setWeight] = useState("");
  const [remarks, setRemarks] = useState("");
  const [traceable, setTraceable] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  const netKg = weight.trim() ? parseKilograms(weight) : undefined;
  const bagCount = bags.trim()
    ? /^\d{1,6}$/.test(bags.trim())
      ? Number(bags.trim())
      : null
    : undefined;

  const missing = (): string | null => {
    if (!validDay(date)) return "Enter the dispatch date as YYYY-MM-DD.";
    if (!vehicle.trim()) return "Enter the truck's number plate.";
    if (!driver.trim()) return "Enter the driver's name.";
    if (bagCount === null)
      return "Enter the bags loaded as a whole number, or leave it empty.";
    if (netKg === null)
      return "Enter the weight in kilograms, or leave it empty.";
    return null;
  };

  const press = async () => {
    if (busy) return;
    const gap = missing();
    if (gap) return setProblem(gap);
    if (!reviewing) {
      setProblem(null);
      return setReviewing(true);
    }
    const said = (value: string) => (value.trim() ? value.trim() : undefined);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await recordDispatch({
        date,
        vehicle: vehicle.trim(),
        driver: driver.trim(),
        traceable,
        ...(said(driverPhone) ? { driverPhone: said(driverPhone) } : {}),
        ...(said(buyer) ? { buyer: said(buyer) } : {}),
        ...(said(coffeeType) ? { coffeeType: said(coffeeType) } : {}),
        ...(said(warehouse) ? { warehouse: said(warehouse) } : {}),
        ...(said(seals) ? { seals: said(seals) } : {}),
        ...(said(batches) ? { batches: said(batches) } : {}),
        ...(said(remarks) ? { remarks: said(remarks) } : {}),
        ...(typeof bagCount === "number" ? { bags: bagCount } : {}),
        ...(typeof netKg === "number" ? { netKg } : {}),
      });
      if (!answer.ok) {
        setReviewing(false);
        return setProblem(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 7000 });
      if (router.canGoBack()) router.back();
      else router.replace("/dispatch");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot record a dispatch."
          : "We could not tell whether the dispatch was saved. Check the Monitoring list before saving it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };
  const field = (label: string, input: React.ReactNode) => (
    <View>
      <Text className="mb-stack font-body-medium">{label}</Text>
      {input}
    </View>
  );
  const row = (label: string, value: string) =>
    value ? (
      <View className="mt-stack flex-row items-start gap-item">
        <Text variant="caption" className="flex-1">
          {label}
        </Text>
        <Text className="flex-1 text-right">{value}</Text>
      </View>
    ) : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: reviewing ? "Check the dispatch" : "Record a dispatch",
          headerBackTitle: "Dispatch",
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {!reviewing ? (
          <View className="gap-item">
            <Text variant="caption">
              The truck and the driver are needed. The form number is given when
              you save.
            </Text>
            {field(
              "Dispatch date",
              <Input
                accessibilityLabel="Dispatch date"
                placeholder="YYYY-MM-DD"
                keyboardType="number-pad"
                value={date}
                onChangeText={(value) => typing(setDate)(dayText(value))}
              />,
            )}
            {field(
              "Truck",
              <Input
                accessibilityLabel="Truck"
                placeholder="Number plate"
                autoCapitalize="characters"
                value={vehicle}
                onChangeText={typing(setVehicle)}
              />,
            )}
            {field(
              "Driver",
              <Input
                accessibilityLabel="Driver"
                placeholder="Name"
                autoCapitalize="words"
                value={driver}
                onChangeText={typing(setDriver)}
              />,
            )}
            {field(
              "Driver's phone",
              <Input
                accessibilityLabel="Driver's phone"
                placeholder="Optional"
                keyboardType="phone-pad"
                value={driverPhone}
                onChangeText={setDriverPhone}
              />,
            )}
            {field(
              "Buyer or destination",
              <Input
                accessibilityLabel="Buyer or destination"
                placeholder="Optional"
                value={buyer}
                onChangeText={setBuyer}
              />,
            )}
            {field(
              "Coffee type",
              <Input
                accessibilityLabel="Coffee type"
                placeholder="Optional"
                value={coffeeType}
                onChangeText={setCoffeeType}
              />,
            )}
            {field(
              "Dispatched from",
              <Input
                accessibilityLabel="Dispatched from"
                placeholder="Store or warehouse (optional)"
                value={warehouse}
                onChangeText={setWarehouse}
              />,
            )}
            <View className="flex-row gap-item">
              <View className="flex-1">
                {field(
                  "Bags loaded",
                  <Input
                    accessibilityLabel="Bags loaded"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={bags}
                    onChangeText={typing(setBags)}
                  />,
                )}
              </View>
              <View className="flex-1">
                {field(
                  "Weight at store, kg",
                  <Input
                    accessibilityLabel="Weight at store"
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={weight}
                    onChangeText={typing(setWeight)}
                  />,
                )}
              </View>
            </View>
            {field(
              "Seal numbers",
              <Input
                accessibilityLabel="Seal numbers"
                placeholder="Optional"
                autoCapitalize="characters"
                value={seals}
                onChangeText={setSeals}
              />,
            )}
            {field(
              "Lot or batch numbers",
              <Input
                accessibilityLabel="Lot or batch numbers"
                placeholder="Optional"
                autoCapitalize="characters"
                value={batches}
                onChangeText={setBatches}
              />,
            )}
            <View className="rounded-card bg-card px-inset py-stack">
              <Toggle
                label="Traceability confirmed"
                value={traceable}
                onChange={setTraceable}
              />
            </View>
            {field(
              "Remarks",
              <Input
                accessibilityLabel="Remarks"
                className="min-h-[88px]"
                placeholder="Optional"
                multiline
                textAlignVertical="top"
                value={remarks}
                onChangeText={setRemarks}
              />,
            )}
          </View>
        ) : (
          <View>
            <Text variant="caption">Dispatch on {dayLabel(date)}</Text>
            <Text
              className="mt-inline font-display text-foreground"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ fontSize: 40, lineHeight: 50 }}
            >
              {vehicle.trim().toUpperCase()}
            </Text>
            <View className="mt-item rounded-card bg-card p-inset">
              {row(
                "Driver",
                [driver.trim(), driverPhone.trim()].filter(Boolean).join(", "),
              )}
              {row("Buyer or destination", buyer.trim())}
              {row("Coffee type", coffeeType.trim())}
              {row("Dispatched from", warehouse.trim())}
              {row(
                "Bags loaded",
                typeof bagCount === "number" ? String(bagCount) : "",
              )}
              {row(
                "Weight at store",
                typeof netKg === "number" ? kg(netKg) : "",
              )}
              {row("Seal numbers", seals.trim())}
              {row("Lot or batch numbers", batches.trim())}
              {row("Traceability", traceable ? "Confirmed" : "Not confirmed")}
              {row("Remarks", remarks.trim())}
            </View>
            <Text className="mt-item">
              Saving gives this dispatch its form number. Quality attaches its
              analysis to that number, and you can scan the signed form onto it.
            </Text>
            <Button
              variant="tinted"
              className="mt-item min-h-[48px]"
              onPress={() => setReviewing(false)}
            >
              Change something
            </Button>
          </View>
        )}
      </ScrollView>
      <PinnedBar
        label={reviewing ? "Record dispatch" : "Check the dispatch"}
        busy={busy}
        problem={problem}
        onPress={() => void press()}
      />
    </KeyboardAvoidingView>
  );
}
