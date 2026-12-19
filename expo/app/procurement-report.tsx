import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, getDailyProcurementReport, saveDailyProcurementReport, type GetDailyProcurementReportOutput } from "@/lib/api.gen";
import { dayLabel } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { parseAmount, parseCount } from "@/lib/report-form";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Today = GetDailyProcurementReportOutput;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; today: Today };

const NOTES = [
  { key: "observations", label: "Observations (required)", hint: "Supplier behaviour, quality, competition, prices" },
  { key: "issues", label: "Issues or challenges", hint: "Anything blocking procurement today" },
  { key: "actionsTaken", label: "Actions taken", hint: "Calls made, reminders sent, contracts followed up" },
  { key: "deliveriesExpected", label: "Deliveries expected", hint: "Supplier, quantity and expected date" },
  { key: "marketNotes", label: "Market notes", hint: "Prevailing market prices and competitor activity" },
  { key: "planNextDay", label: "Plan for tomorrow", hint: "Priorities and supplier visits planned" },
] as const;
type NoteKey = (typeof NOTES)[number]["key"];
const EMPTY: Record<NoteKey, string> = {
  observations: "",
  issues: "",
  actionsTaken: "",
  deliveriesExpected: "",
  marketNotes: "",
  planNextDay: "",
};

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

export default function ProcurementReportScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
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
  const [suppliers, setSuppliers] = useState("");
  const [kilograms, setKilograms] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState(EMPTY);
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
    if (!ready) return;
    let current = true;
    setState({ kind: "loading" });
    getDailyProcurementReport()
      .then((today) => {
        if (!current) return;
        const saved = today.report;
        if (saved) {
          setSuppliers(String(saved.suppliersVisited));
          setKilograms(String(saved.kilogramsPurchased));
          setPrice(String(saved.averagePrice));
          setNotes({
            observations: saved.observations,
            issues: saved.issues,
            actionsTaken: saved.actionsTaken,
            deliveriesExpected: saved.deliveriesExpected,
            marketNotes: saved.marketNotes,
            planNextDay: saved.planNextDay,
          });
        }
        setState({ kind: "ready", today });
      })
      .catch((error: unknown) => {
        if (!current || signedOut(error)) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Procurement."
              : error instanceof BackendUnavailableError
                ? "The daily report is not available here."
                : "We could not open today's report. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;

  const today = state.kind === "ready" ? state.today : null;
  const filed = today?.report ?? null;
  const action = filed ? "Update and resend to admins" : "Submit to admins";

  const submit = async () => {
    if (busy || !today) return;
    const typedSuppliers = parseCount(suppliers);
    if (typedSuppliers === null) return setProblem("Type the suppliers visited as a whole number, for example 4.");
    const typedKilograms = parseAmount(kilograms, 10_000_000);
    if (typedKilograms === null) return setProblem("Type the kilograms purchased as a figure, for example 1,240.");
    const typedPrice = parseAmount(price, 1_000_000);
    if (typedPrice === null) return setProblem("Type the average price per kilogram as a figure, for example 14,800.");
    if (!notes.observations.trim()) return setProblem("Describe what you observed today.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await saveDailyProcurementReport({
        suppliersVisited: typedSuppliers,
        kilogramsPurchased: typedKilograms,
        averagePrice: typedPrice,
        observations: notes.observations.trim(),
        ...Object.fromEntries(
          NOTES.filter((note) => note.key !== "observations" && notes[note.key].trim()).map((note) => [
            note.key,
            notes[note.key].trim(),
          ]),
        ),
      });
      // Refused: say why, and keep what was typed.
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      if (router.canGoBack()) router.back();
      else router.replace("/procurement");
    } catch (error) {
      if (signedOut(error)) return;
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account does not have access to Procurement."
          : "We could not file the report. Nothing you typed is lost. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const figure = (label: string, hint: string, value: string, change: (text: string) => void) => (
    <>
      <Label>{label}</Label>
      <Input
        accessibilityLabel={label}
        placeholder={hint}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={(text) => {
          change(text);
          setProblem(null);
        }}
      />
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Daily report", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: today ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading today's report" className="gap-stack">
            <View className="min-h-[76px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
            <View className="min-h-[120px] rounded-card bg-muted" />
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
        {today ? (
          <>
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                {filed ? (filed.emailed ? "Filed and emailed today" : "Filed today, not emailed yet") : "Not filed today"}
              </Text>
              <Text variant="caption" className="mt-inline">
                Filing as {today.filingAs} for {dayLabel(today.date)}. The report goes to the administrators' emails for
                review.
              </Text>
            </View>
            {figure("Suppliers visited or engaged", "0", suppliers, setSuppliers)}
            {figure("Kilograms purchased", "0", kilograms, setKilograms)}
            {figure("Average price (UGX per kg)", "0", price, setPrice)}
            {NOTES.map((note) => (
              <View key={note.key}>
                <Label>{note.label}</Label>
                <Input
                  accessibilityLabel={note.label}
                  placeholder={note.hint}
                  multiline
                  maxLength={4000}
                  className={note.key === "observations" ? "min-h-[120px]" : "min-h-[88px]"}
                  style={{ textAlignVertical: "top" }}
                  value={notes[note.key]}
                  onChangeText={(text) => {
                    setNotes((before) => ({ ...before, [note.key]: text }));
                    setProblem(null);
                  }}
                />
              </View>
            ))}
            <Text variant="caption" className="mt-group">
              You can change today's report until midnight; each person has one report a day.
            </Text>
          </>
        ) : null}
      </ScrollView>
      {today ? (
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
              accessibilityLabel={action}
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={() => void submit()}
              className="min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
            >
              {busy ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text className="font-body-semibold text-primary-foreground">{action}</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
