import * as Crypto from "expo-crypto";
import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SupplierPicker, type Supplier } from "@/components/store/SupplierPicker";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import {
  ApiError,
  createStoreDelivery,
  listDeliverySamplingOrders,
  reserveStoreDeliveryBatch,
  type ListDeliverySamplingOrdersOutput,
} from "@/lib/api.gen";
import { parseBags, parseKilograms, ugandaDay } from "@/lib/delivery-form";
import { shortDay, ugandaTime } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Order = ListDeliverySamplingOrdersOutput["orders"][number];
type CoffeeType = "arabica" | "robusta";
type Loaded<T> = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: T[] };

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

export default function NewDeliveryScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  useToastClearance(space.item + 52 + space.item);
  const colors = useThemeColors();
  const toast = useToast();
  const ready = phase.kind === "ready";

  const [coffeeType, setCoffeeType] = useState<CoffeeType | null>(null);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [day, setDay] = useState(() => ugandaDay(0));
  const [kilograms, setKilograms] = useState("");
  const [bags, setBags] = useState("");
  const [sample, setSample] = useState<"yes" | "no" | null>(null);
  const [orders, setOrders] = useState<Loaded<Order>>({ kind: "loading" });
  const [orderRound, setOrderRound] = useState(0);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [batch, setBatch] = useState<{ day: string; number: string } | null>(null);
  const [batchFailed, setBatchFailed] = useState(false);
  const [batchRound, setBatchRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // One id per filled form, so a save sent twice is recorded once.
  const opId = useRef(Crypto.randomUUID());
  const [days] = useState(() => [ugandaDay(0), ugandaDay(1)] as const);

  const signedOut = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        void recheckSession();
        return true;
      }
      return false;
    },
    [recheckSession],
  );

  // The batch number is set aside as soon as the day is known and shown while the delivery is entered.
  useEffect(() => {
    if (!ready) return;
    let current = true;
    setBatch(null);
    setBatchFailed(false);
    reserveStoreDeliveryBatch({ date: day })
      .then((reserved) => {
        if (current) setBatch({ day: reserved.date, number: reserved.batchNumber });
      })
      .catch((error: unknown) => {
        if (current && !signedOut(error)) setBatchFailed(true);
      });
    return () => {
      current = false;
    };
  }, [batchRound, day, ready, signedOut]);

  // The supplier's sampling orders, once a sample is said to have been taken.
  const supplierId = supplier?.id;
  useEffect(() => {
    if (!ready || sample !== "yes" || !supplierId) return;
    let current = true;
    setOrders({ kind: "loading" });
    listDeliverySamplingOrders({ supplierId })
      .then((found) => {
        if (current) setOrders({ kind: "ready", items: found.orders });
      })
      .catch((error: unknown) => {
        if (current && !signedOut(error)) setOrders({ kind: "error" });
      });
    return () => {
      current = false;
    };
  }, [orderRound, ready, sample, signedOut, supplierId]);

  if (!ready) return <Redirect href="/" />;

  const batchNumber = batch?.day === day ? batch.number : null;

  const save = async () => {
    if (busy) return;
    const kg = parseKilograms(kilograms);
    const bagCount = parseBags(bags);
    const missing = !coffeeType
      ? "Choose the coffee type."
      : !supplier
        ? "Choose the supplier."
        : kg === null
          ? "Enter the kilograms as a figure above zero, for example 1240.5."
          : bagCount === null
            ? "Enter the number of bags as a whole number above zero."
            : sample === null
              ? "Say whether a sample was taken."
              : sample === "yes" && !orderId
                ? "Choose the sampling order for this delivery."
                : !batchNumber
                  ? "Wait for the batch number before saving."
                  : null;
    if (missing || !coffeeType || !supplier || kg === null || bagCount === null || !batchNumber) {
      setProblem(missing);
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const result = await createStoreDelivery({
        opId: opId.current,
        supplierId: supplier.id,
        coffeeType,
        date: day,
        kilograms: kg,
        bags: bagCount,
        batchNumber,
        sampleTaken: sample === "yes",
        ...(sample === "yes" && orderId ? { samplingOrderId: orderId } : {}),
      });
      if (!result.ok) {
        // The existing delivery checks refused it: say why, and keep what was typed.
        setProblem(result.newBatchNeeded ? `${result.message} A new batch number is being assigned; save again.` : result.message);
        if (result.newBatchNeeded) setBatchRound((round) => round + 1);
        if (sample === "yes") setOrderRound((round) => round + 1);
        return;
      }
      success();
      toast.show({ message: result.message });
      if (router.canGoBack()) router.back();
      else router.replace("/store");
    } catch (error) {
      if (signedOut(error)) return;
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot record deliveries."
          : "We could not save the delivery. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const clear = () => setProblem(null);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "New delivery", headerBackTitle: "Store" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <Label>Coffee type</Label>
        <Choice
          label="Coffee type"
          value={coffeeType}
          options={[
            { value: "arabica", label: "Arabica" },
            { value: "robusta", label: "Robusta" },
          ]}
          onChange={(value) => {
            setCoffeeType(value);
            clear();
          }}
        />

        <Label>Supplier</Label>
        <SupplierPicker
          supplier={supplier}
          onSignedOut={signedOut}
          onChange={(picked) => {
            setSupplier(picked);
            setOrderId(null);
            clear();
          }}
        />

        <Label>Delivery day</Label>
        <Choice
          label="Delivery day"
          value={day}
          options={[
            { value: days[0], label: `Today, ${shortDay(days[0])}` },
            { value: days[1], label: `Yesterday, ${shortDay(days[1])}` },
          ]}
          onChange={(value) => {
            setDay(value);
            clear();
          }}
        />

        <View className="flex-row gap-item">
          <View className="flex-1">
            <Label>Kilograms</Label>
            <Input
              accessibilityLabel="Kilograms"
              placeholder="0"
              keyboardType="decimal-pad"
              value={kilograms}
              onChangeText={(value) => {
                setKilograms(value);
                clear();
              }}
            />
          </View>
          <View className="flex-1">
            <Label>Bags</Label>
            <Input
              accessibilityLabel="Bags"
              placeholder="0"
              keyboardType="number-pad"
              value={bags}
              onChangeText={(value) => {
                setBags(value);
                clear();
              }}
            />
          </View>
        </View>

        <Label>Was a sample taken?</Label>
        <Choice
          label="Was a sample taken?"
          value={sample}
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          onChange={(value) => {
            setSample(value);
            setOrderId(null);
            clear();
          }}
        />
        {sample === "yes" ? (
          !supplier ? (
            <Text variant="caption" className="mt-stack">
              Choose the supplier to see their sampling orders.
            </Text>
          ) : orders.kind === "loading" ? (
            <View accessibilityLabel="Loading sampling orders" className="mt-stack min-h-[56px] rounded-card bg-muted" />
          ) : orders.kind === "error" ? (
            <View className="mt-stack rounded-card bg-card p-inset">
              <Text>We could not load the sampling orders.</Text>
              <Button variant="tinted" className="mt-item" onPress={() => setOrderRound((round) => round + 1)}>
                Try again
              </Button>
            </View>
          ) : orders.items.length === 0 ? (
            <Text accessibilityRole="alert" className="mt-stack text-destructive">
              This supplier has no sampling order waiting to be attached.
            </Text>
          ) : (
            <View accessibilityRole="radiogroup" accessibilityLabel="Sampling order" className="mt-stack rounded-card bg-card">
              {orders.items.map((order, index) => {
                const chosen = order.id === orderId;
                const name = order.orderNumber ?? "Sampling order";
                return (
                  <Pressable
                    key={order.id}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    aria-checked={chosen}
                    onPress={() => {
                      if (!chosen) tick();
                      setOrderId(order.id);
                      clear();
                    }}
                    className={`min-h-[56px] flex-row items-center gap-item px-inset py-stack active:bg-secondary ${index > 0 ? "border-t-hairline border-border" : ""}`}
                  >
                    <View className="flex-1">
                      <Text className={chosen ? "font-body-semibold" : "font-body-medium"}>{name}</Text>
                      <Text variant="caption">
                        {ugandaTime(order.deliveryTime)}, {order.sampleType}
                      </Text>
                    </View>
                    {chosen ? <SymbolView {...symbolProps("checkmark")} size={18} tintColor={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )
        ) : null}

        <Label>Batch number</Label>
        {batchFailed ? (
          <View className="rounded-card bg-card p-inset">
            <Text>We could not assign a batch number.</Text>
            <Button variant="tinted" className="mt-item" onPress={() => setBatchRound((round) => round + 1)}>
              Try again
            </Button>
          </View>
        ) : (
          <Text
            accessibilityLabel={batchNumber ? `Batch number ${batchNumber}` : "Assigning batch number"}
            className={batchNumber ? "font-body-semibold text-lg" : "text-muted-foreground"}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {batchNumber ?? "Assigning…"}
          </Text>
        )}
      </ScrollView>

      <View
        className="border-t-hairline border-border bg-background"
        style={{
          paddingTop: space.item,
          paddingBottom: insets.bottom + space.item,
          paddingLeft: insets.left + space.margin,
          paddingRight: insets.right + space.margin,
        }}
      >
        <View style={readable}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="mb-item text-destructive">
              {problem}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save delivery"
            disabled={busy}
            onPress={() => void save()}
            className="min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
          >
            {busy ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : (
              <Text className="font-body-semibold text-primary-foreground">Save delivery</Text>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
