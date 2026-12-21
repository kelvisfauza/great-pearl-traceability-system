import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native/Toggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  fileDispatchReport,
  getDispatchReportForm,
  type GetDispatchReportFormOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseKilograms } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; form: GetDispatchReportFormOutput };
// The website's deduction reasons.
const REASONS = [
  "Torn Bags",
  "Quality Issue",
  "Moisture",
  "Weight Discrepancy",
  "Other",
];
const count = (text: string) =>
  text.trim() === ""
    ? 0
    : /^\d{1,6}$/.test(text.trim())
      ? Number(text.trim())
      : null;
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function DispatchReportScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [location, setLocation] = useState("");
  const [buyer, setBuyer] = useState("");
  const [coffeeType, setCoffeeType] = useState("");
  const [buyerBags, setBuyerBags] = useState("");
  const [buyerWeight, setBuyerWeight] = useState("");
  const [qualityChecked, setQualityChecked] = useState(false);
  const [qualityRemarks, setQualityRemarks] = useState("");
  const [bagsDeducted, setBagsDeducted] = useState("");
  const [deductedWeight, setDeductedWeight] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [remarks, setRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    if (!id)
      return setState({
        kind: "error",
        message: "This dispatch record could not be opened.",
      });
    setState({ kind: "loading" });
    try {
      const form = await getDispatchReportForm({ id });
      setLocation((current) => current || form.location);
      setBuyer((current) => current || form.buyer);
      setCoffeeType((current) => current || form.coffeeType);
      setState({ kind: "ready", form });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({
        kind: "error",
        message: failureWords(error, "open this dispatch record", "Dispatch"),
      });
    }
  }, [id, recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const form = state.kind === "ready" ? state.form : null;
  const open = form && !form.filed && form.canFile;
  const buyerKg = parseKilograms(buyerWeight);
  const bagsCounted = count(buyerBags);
  const bagsOff = count(bagsDeducted);
  const kgOff =
    deductedWeight.trim() === "" ? 0 : parseKilograms(deductedWeight);
  const gap =
    form && buyerKg !== null
      ? Math.round((form.storeKilograms - buyerKg) * 100) / 100
      : null;

  const missing = (): string | null => {
    if (!location.trim()) return "Enter where the coffee was dispatched from.";
    if (!buyer.trim()) return "Enter the buyer.";
    if (!coffeeType.trim()) return "Enter the coffee type.";
    if (bagsCounted === null)
      return "Enter the bags the buyer counted as a whole number.";
    if (buyerKg === null) return "Enter the weight the buyer measured.";
    if (bagsOff === null)
      return "Enter the bags deducted as a whole number, or leave it empty.";
    if (kgOff === null)
      return "Enter the kilograms deducted, or leave it empty.";
    if ((bagsOff > 0 || kgOff > 0) && reasons.length === 0)
      return "Choose why the buyer deducted.";
    return null;
  };

  const press = async () => {
    if (busy || !form || !id) return;
    const hole = missing();
    if (hole) return setProblem(hole);
    if (!reviewing) {
      setProblem(null);
      return setReviewing(true);
    }
    if (
      buyerKg === null ||
      bagsCounted === null ||
      bagsOff === null ||
      kgOff === null
    )
      return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await fileDispatchReport({
        id,
        storeKilograms: form.storeKilograms,
        location: location.trim(),
        buyer: buyer.trim(),
        coffeeType: coffeeType.trim(),
        supervisor: form.supervisor,
        buyerBags: bagsCounted,
        buyerKg,
        qualityChecked,
        bagsDeducted: bagsOff,
        deductedKg: kgOff,
        reasons,
        ...(qualityRemarks.trim()
          ? { qualityRemarks: qualityRemarks.trim() }
          : {}),
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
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
        "We could not tell whether the report was filed. Check the Reports list before filing it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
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
  const gapWords =
    gap === null
      ? undefined
      : gap === 0
        ? "Same as the store weight"
        : gap > 0
          ? `${kg(gap)} less than the store weighed`
          : `${kg(-gap)} more than the store weighed`;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: reviewing ? "Check the report" : "Dispatch report",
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
        {state.kind === "loading" ? (
          <View
            accessibilityLabel="Loading the dispatch record"
            className="gap-item"
          >
            {[0, 1, 2].map((i) => (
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
        {form ? (
          <View className="mb-item rounded-card bg-card p-inset">
            <Text className="font-body-semibold">{form.formNumber}</Text>
            <Text variant="caption" className="mt-inline" style={tabular}>
              {[
                form.date ? dayLabel(form.date) : null,
                form.vehicle,
                `${form.storeBags} bags`,
                `${kg(form.storeKilograms)} at store`,
              ]
                .filter(Boolean)
                .join(", ")}
            </Text>
            {form.filed ? (
              <Text className="mt-stack">
                This dispatch already has its report.
              </Text>
            ) : null}
            {!form.filed && !form.canFile ? (
              <Text className="mt-stack">
                Only Store, Logistics and administrators file the report.
              </Text>
            ) : null}
          </View>
        ) : null}
        {open && !reviewing ? (
          <View className="gap-item">
            {field(
              "Dispatched from",
              <Input
                accessibilityLabel="Dispatched from"
                value={location}
                onChangeText={typing(setLocation)}
              />,
            )}
            {field(
              "Buyer",
              <Input
                accessibilityLabel="Buyer"
                value={buyer}
                onChangeText={typing(setBuyer)}
              />,
            )}
            {field(
              "Coffee type",
              <Input
                accessibilityLabel="Coffee type"
                value={coffeeType}
                onChangeText={typing(setCoffeeType)}
              />,
            )}
            <View className="flex-row gap-item">
              <View className="flex-1">
                {field(
                  "Bags the buyer counted",
                  <Input
                    accessibilityLabel="Bags the buyer counted"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={buyerBags}
                    onChangeText={typing(setBuyerBags)}
                  />,
                )}
              </View>
              <View className="flex-1">
                {field(
                  "Buyer's weight, kg",
                  <Input
                    accessibilityLabel="Buyer's weight"
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={buyerWeight}
                    onChangeText={typing(setBuyerWeight)}
                  />,
                )}
              </View>
            </View>
            {gapWords ? <Text variant="caption">{gapWords}</Text> : null}
            <View className="rounded-card bg-card px-inset py-stack">
              <Toggle
                label="Buyer checked the quality"
                value={qualityChecked}
                onChange={setQualityChecked}
              />
            </View>
            {qualityChecked
              ? field(
                  "Buyer's quality remarks",
                  <Input
                    accessibilityLabel="Buyer's quality remarks"
                    placeholder="Optional"
                    value={qualityRemarks}
                    onChangeText={setQualityRemarks}
                  />,
                )
              : null}
            <View className="flex-row gap-item">
              <View className="flex-1">
                {field(
                  "Bags deducted",
                  <Input
                    accessibilityLabel="Bags deducted"
                    placeholder="0"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={bagsDeducted}
                    onChangeText={typing(setBagsDeducted)}
                  />,
                )}
              </View>
              <View className="flex-1">
                {field(
                  "Kilograms deducted",
                  <Input
                    accessibilityLabel="Kilograms deducted"
                    placeholder="0"
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={deductedWeight}
                    onChangeText={typing(setDeductedWeight)}
                  />,
                )}
              </View>
            </View>
            <View>
              <Text className="mb-stack font-body-medium">
                Why the buyer deducted
              </Text>
              <View className="flex-row flex-wrap gap-stack">
                {REASONS.map((reason) => {
                  const on = reasons.includes(reason);
                  return (
                    <Pressable
                      key={reason}
                      accessibilityRole="checkbox"
                      accessibilityLabel={reason}
                      aria-checked={on}
                      onPress={() => {
                        tick();
                        setProblem(null);
                        setReasons((list) =>
                          on
                            ? list.filter((item) => item !== reason)
                            : [...list, reason],
                        );
                      }}
                      className={`min-h-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-input active:bg-secondary"}`}
                    >
                      <Text
                        className={
                          on
                            ? "font-body-semibold text-primary-foreground"
                            : "font-body-medium"
                        }
                      >
                        {reason}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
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
        ) : null}
        {open &&
        reviewing &&
        buyerKg !== null &&
        bagsCounted !== null &&
        bagsOff !== null &&
        kgOff !== null ? (
          <View>
            <Text variant="caption">Buyer weighed</Text>
            <Text
              className="mt-inline font-display text-foreground"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[tabular, { fontSize: 44, lineHeight: 54 }]}
            >
              {kg(buyerKg)}
            </Text>
            {gapWords ? <Text variant="caption">{gapWords}</Text> : null}
            <View className="mt-item rounded-card bg-card p-inset">
              {row("Buyer", buyer.trim())}
              {row("Coffee type", coffeeType.trim())}
              {row("Dispatched from", location.trim())}
              {row("Bags the buyer counted", String(bagsCounted))}
              {row("Buyer checked quality", qualityChecked ? "Yes" : "No")}
              {bagsOff > 0 || kgOff > 0
                ? row("Deducted", `${bagsOff} bags, ${kg(kgOff)}`)
                : row("Deducted", "Nothing")}
              {reasons.length > 0 ? row("Reasons", reasons.join(", ")) : null}
            </View>
            <Text className="mt-item">
              Filing closes this dispatch record: one report is kept for each
              dispatch.
            </Text>
            <Button
              variant="tinted"
              className="mt-item min-h-[48px]"
              onPress={() => setReviewing(false)}
            >
              Change something
            </Button>
          </View>
        ) : null}
      </ScrollView>
      {open ? (
        <PinnedBar
          label={reviewing ? "File the report" : "Check the report"}
          busy={busy}
          problem={problem}
          onPress={() => void press()}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}
