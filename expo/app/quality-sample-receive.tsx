import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, listLabSamples, receiveLabSample, type ListLabSamplesOutput } from "@/lib/api.gen";
import { parseGrams } from "@/lib/assessment-form";
import { parseMoisture } from "@/lib/delivery-form";
import { ugandaTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Sample = ListLabSamplesOutput["samples"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; retry: boolean }
  | { kind: "ready"; sample: Sample };

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row gap-item py-stack">
      <Text variant="caption" className="flex-1">
        {label}
      </Text>
      <Text className="flex-1 text-right font-body-medium">{value}</Text>
    </View>
  );
}

export default function ReceiveSampleScreen() {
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
  const [grams, setGrams] = useState("");
  const [moisture, setMoisture] = useState("");
  const [observation, setObservation] = useState("");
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

  useEffect(() => {
    if (!ready || !id) return;
    let current = true;
    setState({ kind: "loading" });
    listLabSamples()
      .then((list) => {
        if (!current) return;
        const sample = list.samples.find((row) => row.id === id);
        if (!sample || !sample.toReceive)
          return setState({
            kind: "error",
            retry: false,
            message: sample ? "This sample has already been received in the lab." : "This sample is no longer waiting in the lab.",
          });
        setState({ kind: "ready", sample });
      })
      .catch((error: unknown) => {
        if (!current || signedOut(error)) return;
        setState({
          kind: "error",
          retry: true,
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Quality Control."
              : error instanceof BackendUnavailableError
                ? "Lab samples are not available here."
                : "We could not open this sample. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [id, ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;
  if (!id) return <Redirect href="/quality-samples" />;

  const sample = state.kind === "ready" ? state.sample : null;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/quality-samples"));

  const confirm = async () => {
    if (busy || !sample) return;
    const typedGrams = parseGrams(grams);
    if (typedGrams === null) return setProblem("Type the grams received, for example 500.");
    const typedMoisture = moisture.trim() === "" ? null : parseMoisture(moisture.trim());
    if (typedMoisture === null) return setProblem("Type the moisture reading, a figure between 0 and 100.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await receiveLabSample({
        orderId: sample.id,
        grams: typedGrams,
        moisture: typedMoisture,
        ...(observation.trim() ? { observation: observation.trim() } : {}),
      });
      // Refused by the existing checks: say why, and keep what was typed.
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      back();
    } catch (error) {
      if (signedOut(error)) return;
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account does not have access to Quality Control."
          : "We could not confirm the receipt. Go back and check the list before entering it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Receive sample", headerBackTitle: "Samples" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: sample ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading sample" className="gap-stack">
            <View className="min-h-[200px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            {state.retry ? (
              <Button className="mt-item" onPress={() => setRound((n) => n + 1)}>
                Try again
              </Button>
            ) : (
              <Button variant="tinted" className="mt-item" onPress={back}>
                Back to samples
              </Button>
            )}
          </View>
        ) : null}
        {sample ? (
          <>
            <Text variant="caption" className="mb-item">
              Check the sample against the printed order, then confirm with the grams received.
            </Text>
            <View accessibilityLabel="Sampling order" className="rounded-card bg-card px-inset py-stack">
              <Line label="Sampling order" value={sample.orderNumber ?? "Not numbered"} />
              <Line label="Supplier" value={sample.supplier} />
              <Line label="Sample type" value={sample.sampleType} />
              <Line label="To lab" value={ugandaTime(sample.toLabAt)} />
              <Line label="Sampled by" value={sample.sampledBy} />
              {sample.createdBy ? <Line label="Created by" value={sample.createdBy} /> : null}
              {sample.moisture !== null ? <Line label="Store's moisture reading" value={`${sample.moisture}%`} /> : null}
              {sample.notes ? <Line label="Notes" value={sample.notes} /> : null}
            </View>

            <Label>Grams received</Label>
            <Input
              accessibilityLabel="Grams received"
              placeholder="500"
              keyboardType="decimal-pad"
              value={grams}
              onChangeText={(value) => {
                setGrams(value);
                setProblem(null);
              }}
            />
            <Label>Moisture reading (%)</Label>
            <Input
              accessibilityLabel="Moisture reading"
              placeholder="12.5"
              keyboardType="decimal-pad"
              value={moisture}
              onChangeText={(value) => {
                setMoisture(value);
                setProblem(null);
              }}
            />
            <Label>Observation</Label>
            <Input
              accessibilityLabel="Observation"
              placeholder="Condition of the sample, packaging, smell"
              multiline
              className="min-h-[88px]"
              style={{ textAlignVertical: "top" }}
              value={observation}
              onChangeText={setObservation}
            />
            <Text variant="caption" className="mt-group">
              Your name and the time are recorded when you confirm.
            </Text>
          </>
        ) : null}
      </ScrollView>
      {sample ? (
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
            {problem ? (
              <Text accessibilityRole="alert" className="mb-item text-destructive">
                {problem}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm received"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={() => void confirm()}
              className="min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
            >
              {busy ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text className="font-body-semibold text-primary-foreground">Confirm received</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
