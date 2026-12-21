import { Redirect, Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native/Toggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getPriceRequest, submitPriceRequest, type GetPriceRequestOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseAmount } from "@/lib/report-form";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Desk = GetPriceRequestOutput;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };
type Basis = { moisture: string; outturn: string; fm: string };
const BASIS: { key: keyof Basis; label: string }[] = [
  { key: "moisture", label: "Moisture %" },
  { key: "outturn", label: "Outturn %" },
  { key: "fm", label: "Total FM %" },
];

/** Sends the day's buying prices for approval, as the website's price form does. */
export default function TradePricesScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const ready = phase.kind === "ready";
  const [state, setState] = useState<State>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [basis, setBasis] = useState<Record<string, Basis>>({});
  const [ice, setIce] = useState("");
  const [robusta, setRobusta] = useState("");
  const [rate, setRate] = useState("");
  const [textSuppliers, setTextSuppliers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    setState({ kind: "loading" });
    getPriceRequest()
      .then((desk) => current && setState({ kind: "ready", desk }))
      .catch((error: unknown) => {
        if (!current) return;
        if (signedOut(error)) return void recheckSession();
        setState({ kind: "error", message: failureWords(error, "open the price form", "Trade") });
      });
    return () => {
      current = false;
    };
  }, [ready, recheckSession, round]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const waiting = desk?.waiting ?? null;

  const submit = async () => {
    if (busy || !desk) return;
    const typedPrices: Record<string, number> = {};
    const typedBasis: Record<string, { moisture?: number; outturn?: number; fm?: number }> = {};
    for (const row of desk.rows) {
      const name = `${row.location} ${row.quality}`;
      const price = parseAmount(prices[row.key] ?? "", 100_000);
      if (price === null) return setProblem(`Type the ${name} price as a figure up to 100,000, for example 14,800.`);
      if (price > 0) typedPrices[row.key] = price;
      const typed = basis[row.key];
      if (!typed) continue;
      const figures: { moisture?: number; outturn?: number; fm?: number } = {};
      for (const { key, label } of BASIS) {
        if (!typed[key].trim()) continue;
        const value = parseAmount(typed[key].replace(/%$/, ""), 100);
        if (value === null) return setProblem(`Type the ${name} ${label.toLowerCase().replace(" %", "")} as a percentage, for example 14.`);
        figures[key] = value;
      }
      if (Object.keys(figures).length > 0) typedBasis[row.key] = figures;
    }
    if (Object.keys(typedPrices).length === 0) return setProblem("Enter at least one buying price.");
    const market = [parseAmount(ice, 100_000), parseAmount(robusta, 1_000_000), parseAmount(rate, 1_000_000)];
    if (market[0] === null || market[1] === null || market[2] === null) return setProblem("Type the international market figures as numbers, or leave them empty.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await submitPriceRequest({ prices: typedPrices, params: typedBasis, iceArabica: market[0], robusta: market[1], exchangeRate: market[2], textSuppliers });
      // Refused: say why, and keep what was typed.
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      if (router.canGoBack()) router.back();
      else router.replace("/trade");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not send the prices. Nothing you typed is lost. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const locations = desk ? [...new Set(desk.rows.map((row) => row.location))] : [];
  const figure = (label: string, hint: string, value: string, change: (text: string) => void) => (
    <View className="mt-item">
      <Text variant="caption" className="mb-inline">
        {label}
      </Text>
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
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Set buying prices", headerBackTitle: "Trade" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: desk && !waiting ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading the price form" className="gap-stack">
            <View className="min-h-[76px] rounded-card bg-muted" />
            <View className="min-h-[160px] rounded-card bg-muted" />
            <View className="min-h-[160px] rounded-card bg-muted" />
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
        {desk ? (
          <>
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{desk.nextDay ? "Prices for tomorrow" : "Prices for today"}</Text>
              <Text variant="caption" className="mt-inline">
                {dayLabel(desk.targetDay)}. {desk.nextDay ? "After 7 PM the prices you send are for the next day. " : ""}An administrator approves them before they
                reach suppliers and stations.
              </Text>
            </View>
            {desk.rejected.map((row) => (
              <View key={row.id} accessibilityRole="alert" className="mt-item rounded-card bg-card p-inset">
                <Text className="font-body-semibold text-destructive">Your last prices were sent back</Text>
                <Text variant="caption" className="mt-inline">
                  {row.reason ? row.reason : "No reason was given."}
                  {row.reviewedBy ? ` Reviewed by ${row.reviewedBy}.` : ""}
                </Text>
              </View>
            ))}
            {waiting ? (
              <View className="mt-item rounded-card bg-card p-inset">
                <Text className="font-body-semibold">Waiting for approval</Text>
                <Text variant="caption" className="mt-inline">
                  You sent prices{waiting.targetDay ? ` for ${dayLabel(waiting.targetDay)}` : ""} on {ugandaTime(waiting.sentAt)}. You can send new ones once they are
                  reviewed.
                </Text>
              </View>
            ) : (
              <>
                {locations.map((location) => (
                  <View key={location} className="mt-group">
                    <Text className="font-body-semibold">{location}</Text>
                    {desk.rows
                      .filter((row) => row.location === location)
                      .map((row) => {
                        const typed = basis[row.key] ?? { moisture: "", outturn: "", fm: "" };
                        return (
                          <View key={row.key} className="mt-item rounded-card bg-card p-inset">
                            <Text className="font-body-medium">{row.quality}</Text>
                            <Text variant="caption" className="mt-inline">
                              {row.lastPrice === null ? "No saved price" : `Last saved ${ugx(row.lastPrice)} per kg`}
                            </Text>
                            {figure(`${location} ${row.quality} price, UGX per kg`, "Leave empty if not buying", prices[row.key] ?? "", (text) =>
                              setPrices((before) => ({ ...before, [row.key]: text })),
                            )}
                            <View className="mt-item flex-row gap-item">
                              {BASIS.map(({ key, label }) => (
                                <View key={key} className="flex-1">
                                  <Text variant="caption" className="mb-inline" numberOfLines={2}>
                                    {label}
                                  </Text>
                                  <Input
                                    accessibilityLabel={`${location} ${row.quality} ${label}`}
                                    keyboardType="decimal-pad"
                                    value={typed[key]}
                                    onChangeText={(text) => {
                                      setBasis((before) => ({ ...before, [row.key]: { ...typed, [key]: text } }));
                                      setProblem(null);
                                    }}
                                  />
                                </View>
                              ))}
                            </View>
                          </View>
                        );
                      })}
                  </View>
                ))}
                <View className="mt-group">
                  <Text className="font-body-semibold">International market</Text>
                  <View className="mt-item rounded-card bg-card p-inset">
                    {figure("ICE Arabica, US cents per lb", "Optional", ice, setIce)}
                    {figure("Robusta, US dollars per tonne", "Optional", robusta, setRobusta)}
                    {figure("Exchange rate, UGX per US dollar", "Optional", rate, setRate)}
                  </View>
                </View>
                <View className="mt-group rounded-card bg-card p-inset">
                  <Toggle label="Text suppliers when approved" detail="Suppliers get the price text once an administrator approves." value={textSuppliers} onChange={setTextSuppliers} />
                </View>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
      {desk && !waiting ? <PinnedBar label="Send for approval" onPress={() => void submit()} busy={busy} problem={problem} /> : null}
    </KeyboardAvoidingView>
  );
}
