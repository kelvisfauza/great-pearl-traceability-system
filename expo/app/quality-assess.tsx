import * as Crypto from "expo-crypto";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import {
  ApiError,
  checkQualityAssessment,
  createQualityAssessment,
  startQualityAssessment,
  type CheckQualityAssessmentOutput,
  type GetQualityDeskOutput,
  type StartQualityAssessmentOutput,
} from "@/lib/api.gen";
import { parsePrice, parseReading } from "@/lib/assessment-form";
import { dayLabel, kg, ugandaTime, ugx } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { discard, keep, keptAssessment } from "@/lib/offline/outbox";
import { isOffline, readSaved, writeSaved } from "@/lib/offline/saved";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Start = StartQualityAssessmentOutput;
type Result = NonNullable<CheckQualityAssessmentOutput["result"]>;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; start: Start; offline: boolean };

/** With no connection: the delivery as this phone last saw it, from an earlier opening or from the waiting list. */
async function savedStart(id: string): Promise<Start | null> {
  const opened = await readSaved<Start>(`quality-start:${id}`);
  if (opened) return { ...opened.data, referencePrice: null, samplingOrders: [] };
  const desk = await readSaved<GetQualityDeskOutput>("quality-desk");
  const row = desk?.data.waiting.find((item) => item.id === id);
  if (!row) return null;
  return {
    delivery: { id: row.id, date: row.date, supplier: row.supplier, coffeeType: row.coffeeType, robusta: /robusta/i.test(row.coffeeType), kilograms: row.kilograms, bags: row.bags, batchNumber: row.batchNumber },
    canAssess: true,
    reason: null,
    route: "__unknown__",
    referencePrice: null,
    samplingOrders: [],
  };
}
type ReadingKey = "moisture" | "group1" | "group2" | "below12" | "pods" | "husks" | "stones" | "robustaInArabica";

const READINGS: { key: ReadingKey; label: string; arabicaOnly?: boolean }[] = [
  { key: "moisture", label: "Moisture" },
  { key: "group1", label: "Group 1 defects" },
  { key: "group2", label: "Group 2 defects" },
  { key: "below12", label: "Below 12" },
  { key: "pods", label: "Pods" },
  { key: "husks", label: "Husks" },
  { key: "stones", label: "Stones" },
  { key: "robustaInArabica", label: "Robusta in Arabica", arabicaOnly: true },
];
const EMPTY: Record<ReadingKey, string> = {
  moisture: "",
  group1: "",
  group2: "",
  below12: "",
  pods: "",
  husks: "",
  stones: "",
  robustaInArabica: "",
};

const SAVE_LABEL: Record<Result["route"], string> = {
  rejected: "Save as rejected",
  finance: "Save and send to Finance",
  approval: "Save and send for approval",
  __unknown__: "Save assessment",
};
const AFTER: Record<Result["route"], string> = {
  rejected: "No price is saved. Saving records the coffee as rejected, for an administrator to review.",
  finance: "Saving is final: Finance can pay this delivery at this price.",
  approval: "Saving sends this to the Head of Quality for approval.",
  __unknown__: "Saving records this assessment.",
};

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

/** One decimal at most, so a long calculated figure reads plainly. */
const oneDecimal = (value: number) => `${Math.round(value * 10) / 10}%`;

export default function AssessDeliveryScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);
  const colors = useThemeColors();
  const toast = useToast();
  const ready = phase.kind === "ready";

  const [state, setState] = useState<State>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const [price, setPrice] = useState("");
  const [readings, setReadings] = useState(EMPTY);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [assessedBy, setAssessedBy] = useState("");
  const [formNumber, setFormNumber] = useState("");
  const [comments, setComments] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // No connection: the price cannot be worked out, so the readings are kept on this phone to finish later.
  const [noConnection, setNoConnection] = useState(false);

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

  useEffect(() => {
    if (!ready || !id) return;
    let current = true;
    setState({ kind: "loading" });
    /** Fills the form: the website's starting values, then any readings kept on this phone for this delivery. */
    const open = (start: Start, offline: boolean) => {
      setState({ kind: "ready", start, offline });
      setNoConnection(offline);
      setPrice(start.referencePrice === null ? "" : String(start.referencePrice));
      // As on the website, the supplier's newest free sampling order is picked to start with.
      const first = start.samplingOrders[0];
      setOrderId(first?.id ?? null);
      setAssessedBy(first?.sampledBy ?? "");
      setComments(first ? `Priced from sampling order ${first.orderNumber} (${first.sampleType}) sampled by ${first.sampledBy}.` : "");
      const kept = keptAssessment(start.delivery.id);
      if (kept?.kind !== "assessment") return;
      const was = kept.entry;
      if (was.price.trim()) setPrice(was.price);
      setReadings({ ...EMPTY, ...was.readings });
      if (was.orderId && start.samplingOrders.some((order) => order.id === was.orderId)) setOrderId(was.orderId);
      if (was.assessedBy) setAssessedBy(was.assessedBy);
      setFormNumber(was.formNumber);
      if (was.comments) setComments(was.comments);
    };
    startQualityAssessment({ deliveryId: id })
      .then((start) => {
        if (!current) return;
        void writeSaved(`quality-start:${id}`, start);
        open(start, false);
      })
      .catch(async (error: unknown) => {
        if (!current || signedOut(error)) return;
        if (isOffline(error)) {
          const saved = await savedStart(id);
          if (!current) return;
          if (saved) return open(saved, true);
        }
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Quality Control."
              : error instanceof ApiError && error.status === 404
                ? "That delivery was not found."
                : error instanceof BackendUnavailableError
                  ? "Quality Control is not available here."
                  : "We could not open this delivery. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [id, ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;
  if (!id) return <Redirect href="/quality" />;

  const start = state.kind === "ready" ? state.start : null;
  const shown = READINGS.filter((reading) => !reading.arabicaOnly || !start?.delivery.robusta);
  // Any change to what was typed makes the worked-out price stale.
  const changed = () => {
    setResult(null);
    setProblem(null);
  };

  /** What was typed as the request, or the first thing to correct. */
  const entry = () => {
    if (!start) return { problem: "Wait for the delivery to load." } as const;
    const refPrice = parsePrice(price);
    if (refPrice === null) return { problem: "Enter the reference price per kilogram, for example 14000." } as const;
    const values: Partial<Record<ReadingKey, number>> = {};
    for (const reading of shown) {
      const value = parseReading(readings[reading.key]);
      if (value === null) return { problem: `${reading.label} must be a figure between 0 and 100.` } as const;
      if (value !== undefined) values[reading.key] = value;
    }
    const moisture = values.moisture;
    if (moisture === undefined || moisture <= 0) return { problem: "Enter the moisture reading." } as const;
    return {
      problem: null,
      input: {
        deliveryId: start.delivery.id,
        referencePrice: refPrice,
        ...values,
        moisture,
        ...(orderId ? { samplingOrderId: orderId } : {}),
      },
    } as const;
  };

  const workOut = async () => {
    if (busy) return;
    const typed = entry();
    if (typed.problem !== null) return setProblem(typed.problem);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await checkQualityAssessment(typed.input);
      if (!answer.ok || !answer.result) return setProblem(answer.message);
      setNoConnection(false);
      setResult(answer.result);
    } catch (error) {
      if (signedOut(error)) return;
      if (isOffline(error)) {
        setNoConnection(true);
        return setProblem("No connection, so the price cannot be worked out. Keep the readings on this phone and finish when the connection is back.");
      }
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot enter assessments."
          : "We could not work out the price. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  /** Keeps what was typed for this delivery on this phone. Nothing is saved in the system until a person finishes it. */
  const keepReadings = () => {
    if (!start) return;
    if (parseReading(readings.moisture) == null) return setProblem("Enter the moisture reading before keeping it.");
    const kept = keptAssessment(start.delivery.id);
    const stored = keep({
      id: kept?.id ?? Crypto.randomUUID(),
      kind: "assessment",
      state: "finish",
      title: `${start.delivery.supplier}, batch ${start.delivery.batchNumber}`,
      detail: `${kg(start.delivery.kilograms)}, moisture ${readings.moisture.trim().replace(/%$/, "")}%`,
      createdAt: kept?.createdAt ?? new Date().toISOString(),
      message: null,
      entry: { deliveryId: start.delivery.id, price, readings, orderId, assessedBy, formNumber, comments },
    });
    if (!stored) return setProblem("We could not keep the readings on this phone.");
    success();
    toast.show({ message: "Readings kept on this phone. Open them when the connection is back to work out the price and save.", duration: 8000 });
    if (router.canGoBack()) router.back();
    else router.replace("/quality");
  };

  const save = async () => {
    if (busy || !result) return;
    const typed = entry();
    if (typed.problem !== null) return setProblem(typed.problem);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await createQualityAssessment({
        ...typed.input,
        confirmedPricePerKg: result.pricePerKg,
        ...(assessedBy.trim() ? { physicallyAssessedBy: assessedBy.trim() } : {}),
        ...(formNumber.trim() ? { formNumber: formNumber.trim() } : {}),
        ...(comments.trim() ? { comments: comments.trim() } : {}),
      });
      if (!answer.ok) {
        // Refused by the existing checks: say why, and keep what was typed.
        setResult(null);
        return setProblem(answer.message);
      }
      const kept = start ? keptAssessment(start.delivery.id) : null;
      if (kept) discard(kept.id);
      success();
      toast.show({ message: answer.message, duration: 8000 });
      if (router.canGoBack()) router.back();
      else router.replace("/quality");
    } catch (error) {
      if (signedOut(error)) return;
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account cannot enter assessments."
          : "We could not confirm the save. Go back and check the waiting list before entering it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const canAssess = start?.canAssess === true;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Assess delivery", headerBackTitle: "Quality" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: canAssess ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading delivery" className="gap-stack">
            <View className="min-h-[96px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
            <View className="min-h-[200px] rounded-card bg-muted" />
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            <Button className="mt-item" onPress={() => setRound((n) => n + 1)}>
              Try again
            </Button>
          </View>
        ) : null}
        {start ? (
          <>
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{start.delivery.supplier}</Text>
              <Text variant="caption" className="mt-inline">
                {[start.delivery.coffeeType, `batch ${start.delivery.batchNumber}`].filter(Boolean).join(", ")}
              </Text>
              <Text variant="caption">
                {kg(start.delivery.kilograms)}, {start.delivery.bags} bags, delivered {dayLabel(start.delivery.date)}
              </Text>
            </View>
            {!canAssess ? (
              <Text accessibilityRole="alert" className="mt-group">
                {start.reason}
              </Text>
            ) : (
              <>
                <Label>Reference price per kg (UGX)</Label>
                <Input
                  accessibilityLabel="Reference price per kg"
                  placeholder="0"
                  keyboardType="number-pad"
                  value={price}
                  onChangeText={(value) => {
                    setPrice(value);
                    changed();
                  }}
                />
                <Text variant="caption" className="mt-stack">
                  {state.kind === "ready" && state.offline
                    ? "No connection. Type the reference price if you know it, or leave it for when the connection is back."
                    : start.referencePrice === null
                    ? "No buying price is saved for today. Enter the reference price."
                    : `Today's saved ${start.delivery.robusta ? "Robusta" : "Arabica"} buying price is ${ugx(start.referencePrice)}.`}
                </Text>

                <Label>Readings (%)</Label>
                <View className="flex-row flex-wrap gap-item">
                  {shown.map((reading) => (
                    <View key={reading.key} className="min-w-[45%] flex-1">
                      <Text variant="caption" className="mb-inline">
                        {reading.label}
                      </Text>
                      <Input
                        accessibilityLabel={reading.label}
                        placeholder="0"
                        keyboardType="decimal-pad"
                        value={readings[reading.key]}
                        onChangeText={(value) => {
                          setReadings((current) => ({ ...current, [reading.key]: value }));
                          changed();
                        }}
                      />
                    </View>
                  ))}
                </View>
                <Text variant="caption" className="mt-stack">
                  A reading left empty counts as zero.
                </Text>

                {start.samplingOrders.length > 0 ? (
                  <>
                    <Label>Sampling order</Label>
                    <View accessibilityRole="radiogroup" accessibilityLabel="Sampling order" className="rounded-card bg-card">
                      {[...start.samplingOrders, null].map((order, index) => {
                        const chosen = (order?.id ?? null) === orderId;
                        const name = order ? order.orderNumber : "Not from a sampling order";
                        return (
                          <Pressable
                            key={order?.id ?? "none"}
                            accessibilityRole="radio"
                            accessibilityLabel={name}
                            aria-checked={chosen}
                            onPress={() => {
                              if (!chosen) tick();
                              setOrderId(order?.id ?? null);
                              changed();
                            }}
                            className={`min-h-[56px] flex-row items-center gap-item px-inset py-stack active:bg-secondary ${index > 0 ? "border-t-hairline border-border" : ""}`}
                          >
                            <View className="flex-1">
                              <Text className={chosen ? "font-body-semibold" : "font-body-medium"}>{name}</Text>
                              {order ? (
                                <Text variant="caption">
                                  {order.sampleType}, by {order.sampledBy}, to lab {ugandaTime(order.toLabAt)}
                                  {order.received ? ", received" : ", not yet received"}
                                  {order.moisture === null ? "" : `, moisture ${order.moisture}%`}
                                </Text>
                              ) : null}
                            </View>
                            {chosen ? <SymbolView {...symbolProps("checkmark")} size={18} tintColor={colors.primary} /> : null}
                          </Pressable>
                        );
                      })}
                    </View>
                    {orderId ? (
                      <Text variant="caption" className="mt-stack">
                        With a sampling order, every reading from the sample must be filled in.
                      </Text>
                    ) : null}
                  </>
                ) : null}

                <Label>Physically assessed by</Label>
                <Input
                  accessibilityLabel="Physically assessed by"
                  placeholder="Name of the person who assessed the coffee"
                  autoCapitalize="words"
                  value={assessedBy}
                  onChangeText={setAssessedBy}
                />
                <Label>Paper form number</Label>
                <Input
                  accessibilityLabel="Paper form number"
                  placeholder="GAC QA 0001"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={formNumber}
                  onChangeText={setFormNumber}
                />
                <Label>Comments</Label>
                <Input
                  accessibilityLabel="Comments"
                  placeholder="Quality assessment notes"
                  multiline
                  className="min-h-[88px]"
                  style={{ textAlignVertical: "top" }}
                  value={comments}
                  onChangeText={setComments}
                />

                <Text variant="caption" className="mt-group">
                  Discretion amounts, a manually typed price and attaching the stamped analysis form are done on the website.
                </Text>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
      {canAssess ? (
        <View
          onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
          className="border-t-hairline border-border bg-background"
          style={{
            paddingTop: space.item,
            paddingBottom: insets.bottom + space.item,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          }}
        >
          <View style={readable}>
            {result ? (
              <View accessibilityLabel="Worked-out price" className="mb-item">
                {result.rejected ? (
                  <>
                    <Text className="font-body-semibold text-destructive">Rejected</Text>
                    <Text className="mt-inline">{result.reason ?? result.note}</Text>
                  </>
                ) : (
                  <>
                    <Text className="font-display text-foreground" style={{ fontSize: 28, lineHeight: 36 }}>
                      {ugx(result.pricePerKg)}
                    </Text>
                    <Text variant="caption">
                      per kg, {ugx(result.total)} for {start ? kg(start.delivery.kilograms) : ""}
                    </Text>
                    <Text variant="caption">
                      Outturn {oneDecimal(result.outturn)}, foreign matter {oneDecimal(result.foreignMatter)}
                    </Text>
                  </>
                )}
                <Text variant="caption" className="mt-inline">
                  {AFTER[result.route]}
                </Text>
              </View>
            ) : null}
            {problem ? (
              <Text accessibilityRole="alert" className="mb-item text-destructive">
                {problem}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={result ? SAVE_LABEL[result.route] : noConnection ? "Keep readings on this phone" : "Work out price"}
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={() => (result ? void save() : noConnection ? keepReadings() : void workOut())}
              className={`min-h-[52px] items-center justify-center rounded-control px-4 ${result?.rejected ? "bg-destructive active:bg-destructive/90" : "bg-primary active:bg-primary/90"}`}
            >
              {busy ? (
                <ActivityIndicator color={result?.rejected ? colors.destructiveForeground : colors.primaryForeground} />
              ) : (
                <Text className={`font-body-semibold ${result?.rejected ? "text-destructive-foreground" : "text-primary-foreground"}`}>
                  {result ? SAVE_LABEL[result.route] : noConnection ? "Keep readings on this phone" : "Work out price"}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
