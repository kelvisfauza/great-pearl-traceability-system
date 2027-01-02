import * as Crypto from "expo-crypto";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SupplierPicker, type Supplier } from "@/components/store/SupplierPicker";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, createSamplingOrder, notifySamplingOrder, type CreateSamplingOrderOutput } from "@/lib/api.gen";
import { parseMoisture } from "@/lib/delivery-form";
import { ugandaTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { discard, findKept, keep } from "@/lib/offline/outbox";
import { isOffline } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type SampleType = "delivery" | "offer_sample" | "presample" | "dispatch";
type Similar = CreateSamplingOrderOutput["similar"];

const TYPES: readonly { value: SampleType; label: string }[] = [
  { value: "delivery", label: "Delivery" },
  { value: "offer_sample", label: "Offer sample" },
  { value: "presample", label: "Presample" },
  { value: "dispatch", label: "Dispatch" },
];

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

export default function NewSamplingOrderScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  useToastClearance(space.item + 52 + space.item);
  const colors = useThemeColors();
  const toast = useToast();
  const ready = phase.kind === "ready";

  // Most samples are delivery samples, so that answer is already chosen.
  // Opened from Kept on this phone: the order as it was typed, under its own sending number.
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const [kept] = useState(() => {
    const item = draft ? findKept(draft) : null;
    return item?.kind === "samplingOrder" ? item : null;
  });
  const was = kept?.entry;
  // One number per filled form, so an order sent twice is saved once.
  const opId = useRef(kept?.id ?? Crypto.randomUUID());
  const [sampleType, setSampleType] = useState<SampleType>(was?.sampleType ?? "delivery");
  // A kept order has only the supplier's name: it stands as the chosen supplier until another is picked.
  const [supplier, setSupplier] = useState<Supplier | null>(
    was && was.sampleType !== "offer_sample" ? { id: "", name: was.supplierName, phone: null } : null,
  );
  const [sellerName, setSellerName] = useState(was?.sampleType === "offer_sample" ? was.supplierName : "");
  const [sampledBy, setSampledBy] = useState(was?.sampledBy ?? (phase.kind === "ready" ? (phase.staff.name ?? "") : ""));
  const [moisture, setMoisture] = useState(was?.moisture === undefined ? "" : String(was.moisture));
  const [notes, setNotes] = useState(was?.notes ?? "");
  const [similar, setSimilar] = useState<Similar>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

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

  if (!ready) return <Redirect href="/" />;

  const free = sampleType === "offer_sample";
  const changed = () => {
    setProblem(null);
    setSimilar([]);
  };

  const save = async (allowSimilar: boolean) => {
    if (busy) return;
    const supplierName = free ? sellerName.trim() || (supplier?.name ?? "") : (supplier?.name ?? "");
    const reading = moisture.trim() ? parseMoisture(moisture) : undefined;
    const missing = !supplierName
      ? free
        ? "Enter the supplier or seller's name."
        : "Choose the supplier from the list."
      : !sampledBy.trim()
        ? "Enter who took the sample."
        : reading === null
          ? "Moisture must be a figure between 0 and 100."
          : null;
    if (missing || reading === null) {
      setProblem(missing);
      return;
    }
    setBusy(true);
    setProblem(null);
    const entry = {
      supplierName,
      sampleType,
      sampledBy: sampledBy.trim(),
      takenAt: was?.takenAt ?? new Date().toISOString(),
      ...(reading !== undefined ? { moisture: reading } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(allowSimilar ? { allowSimilar: true } : {}),
    };
    try {
      const result = await createSamplingOrder({ ...entry, opId: opId.current });
      if (!result.ok || !result.order) {
        setProblem(result.message);
        setSimilar(result.similar);
        return;
      }
      discard(opId.current);
      success();
      toast.show({ message: result.message });
      // The lab is told in the background; the outcome is said when it is known.
      notifySamplingOrder({ orderId: result.order.id })
        .then((notice) => toast.show({ message: notice.message }))
        .catch(() =>
          toast.show({ message: "The order is saved, but the lab could not be told. Let them know directly." }),
        );
      if (router.canGoBack()) router.back();
      else router.replace("/sampling-orders");
    } catch (error) {
      if (signedOut(error)) return;
      if (isOffline(error)) {
        // No connection: the order stays on this phone under its sending number and is sent later, once.
        const stored = keep({
          id: opId.current,
          kind: "samplingOrder",
          state: "waiting",
          title: supplierName,
          detail: `${TYPES.find((row) => row.value === sampleType)?.label ?? "Sample"}, sampled by ${entry.sampledBy}`,
          createdAt: kept?.createdAt ?? new Date().toISOString(),
          message: null,
          entry,
        });
        if (!stored) return setProblem("We could not keep the order on this phone. Check your connection and try again.");
        success();
        toast.show({ message: "No connection. Kept on this phone; the order gets its number and the lab is told when it is sent.", duration: 7000 });
        if (router.canGoBack()) router.back();
        else router.replace("/sampling-orders");
        return;
      }
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot create sampling orders."
          : "We could not save the sampling order. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const mustConfirm = similar.length > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "New sampling order", headerBackTitle: "Back" }} />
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
        <Label>Sample type</Label>
        <Choice
          wrap
          label="Sample type"
          value={sampleType}
          options={TYPES}
          onChange={(value) => {
            setSampleType(value);
            changed();
          }}
        />

        <Label>{free ? "Supplier or seller" : "Supplier"}</Label>
        {free ? (
          <>
            <Input
              accessibilityLabel="Supplier or seller name"
              placeholder="Supplier or seller's name"
              value={sellerName || supplier?.name || ""}
              onChangeText={(value) => {
                setSellerName(value);
                setSupplier(null);
                changed();
              }}
              autoCorrect={false}
            />
            <Text variant="caption" className="mt-stack">
              Offer samples can use any name.
            </Text>
          </>
        ) : (
          <SupplierPicker
            supplier={supplier}
            onSignedOut={signedOut}
            onChange={(picked) => {
              setSupplier(picked);
              setSellerName("");
              changed();
            }}
          />
        )}

        <Label>Sampled by</Label>
        <Input
          accessibilityLabel="Sampled by"
          placeholder="Name of the person who sampled"
          value={sampledBy}
          onChangeText={(value) => {
            setSampledBy(value);
            setProblem(null);
          }}
          autoCorrect={false}
        />

        <Label>Moisture reading, % (optional)</Label>
        <Input
          accessibilityLabel="Moisture reading"
          placeholder="For example 13.5"
          keyboardType="decimal-pad"
          value={moisture}
          onChangeText={(value) => {
            setMoisture(value);
            setProblem(null);
          }}
        />

        <Label>Notes (optional)</Label>
        <Input
          accessibilityLabel="Notes"
          multiline
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
          className="min-h-[88px]"
          style={{ textAlignVertical: "top" }}
        />

        <Text variant="caption" className="mt-group">
          The time to the lab is recorded as now. The order gets its number when it is saved.
        </Text>

        {mustConfirm ? (
          <View className="mt-group rounded-card bg-card">
            {similar.map((order, index) => (
              <View
                key={order.id}
                className={`min-h-[56px] justify-center px-inset py-stack ${index > 0 ? "border-t-hairline border-border" : ""}`}
              >
                <Text className="font-body-semibold">
                  {order.orderNumber ?? "Sampling order"}, {order.status}
                </Text>
                <Text>{order.supplier}</Text>
                <Text variant="caption">
                  {ugandaTime(order.createdAt)}
                  {order.createdBy ? `, by ${order.createdBy}` : ""}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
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
            accessibilityLabel={mustConfirm ? "It's a new sample, save anyway" : "Save sampling order"}
            disabled={busy}
            onPress={() => void save(mustConfirm)}
            className="min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
          >
            {busy ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : (
              <Text className="font-body-semibold text-primary-foreground">
                {mustConfirm ? "It's a new sample, save anyway" : "Save sampling order"}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
