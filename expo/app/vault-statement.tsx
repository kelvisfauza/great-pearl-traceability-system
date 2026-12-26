import { Redirect, Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { buyMyStatement, quoteMyStatement, type QuoteMyStatementOutput } from "@/lib/api.gen";
import { dayLabel, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { brand, space, useThemeColors } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

const PERIODS = [
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "last_3_months", label: "Last 3 months" },
] as const;
type Period = (typeof PERIODS)[number]["key"];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; quote: QuoteMyStatementOutput };

// A person's own wallet statement as a PDF: the price is shown first, taken only when the file is made.
export default function VaultStatementScreen() {
  const { ready, open, touch, failure } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [period, setPeriod] = useState<Period>("this_month");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<{ message: string; url: string | null } | null>(null);

  const load = useCallback(
    async (chosen: Period) => {
      setState({ kind: "loading" });
      try {
        setState({ kind: "ready", quote: await quoteMyStatement({ period: chosen }) });
      } catch (error) {
        const message = failure(error, "work out the price of your statement");
        if (message) setState({ kind: "error", message });
      }
    },
    [failure],
  );

  useEffect(() => {
    if (ready && open) void load(period);
  }, [load, open, period, ready]);

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const quote = state.kind === "ready" ? state.quote : null;
  const short = quote ? quote.available < quote.fee : false;
  const openFile = (url: string) => void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(() => undefined);

  const buy = async () => {
    if (busy || !quote) return;
    touch();
    setBusy(true);
    setProblem(null);
    try {
      const answer = await buyMyStatement({ period, fee: quote.fee });
      if (!answer.ok) {
        setProblem(answer.message);
        // The price may have changed: show the new one before the person confirms again.
        if (answer.fee !== quote.fee) await load(period);
        return;
      }
      success();
      setMade({ message: answer.message, url: answer.url });
      if (answer.url) openFile(answer.url);
    } catch (error) {
      const message = failure(error, "tell whether your statement was made");
      if (message) setProblem(`${message} Look at your last 3 transactions before trying again: if a statement charge is there, do not pay twice.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Download statement", headerBackTitle: "Back" }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group }]}>
        {made ? (
          <View>
            <View accessibilityRole="alert" className="rounded-card bg-primary/10 p-inset">
              <Text>{made.message}</Text>
            </View>
            {made.url ? (
              <>
                <Button className="mt-item min-h-[48px]" onPress={() => made.url && openFile(made.url)}>
                  Open the PDF again
                </Button>
                <Text variant="caption" className="mt-stack">
                  The link works for 15 minutes. Save or share the PDF from the page that opens.
                </Text>
              </>
            ) : null}
            <Button variant="ghost" className="mt-item min-h-[48px]" onPress={() => { setMade(null); void load(period); }}>
              Make another statement
            </Button>
          </View>
        ) : (
          <View>
            <Text variant="caption">Choose the period</Text>
            <View className="mt-stack flex-row flex-wrap gap-stack">
              {PERIODS.map((option) => {
                const on = option.key === period;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    disabled={busy}
                    onPress={() => { touch(); setProblem(null); setPeriod(option.key); }}
                    className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-card active:bg-secondary"}`}
                  >
                    <Text className={on ? "font-body-semibold text-primary-foreground" : "font-body-medium"}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {state.kind === "loading" ? <View accessibilityLabel="Working out the price" className="mt-item min-h-[150px] rounded-card bg-muted" /> : null}
            {state.kind === "error" ? (
              <View className="mt-item rounded-card bg-card p-inset">
                <Text>{state.message}</Text>
                <Button className="mt-item" onPress={() => void load(period)}>
                  Try again
                </Button>
              </View>
            ) : null}
            {quote ? (
              <View className="mt-item rounded-card bg-card p-inset">
                <Text variant="caption">
                  {dayLabel(quote.from)} to {dayLabel(quote.to)}
                </Text>
                <Text className="mt-inline font-display text-foreground" style={{ fontSize: 34, lineHeight: 42 }}>
                  {ugx(quote.fee)}
                </Text>
                <Text className="mt-inline">
                  {quote.transactions.toLocaleString("en-US")} {quote.transactions === 1 ? "transaction" : "transactions"} on {quote.pages} {quote.pages === 1 ? "page" : "pages"}, at {ugx(quote.feePerPage)} per page.
                </Text>
                <Text variant="caption" className="mt-stack">
                  {short ? `Your wallet has ${ugx(quote.available)} available, which is not enough.` : "Taken from your wallet when the PDF is made."}
                </Text>
              </View>
            ) : null}
            {problem ? (
              <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
                <Text className="text-destructive">{problem}</Text>
              </View>
            ) : null}
            {quote ? (
              busy ? (
                <View accessibilityRole="progressbar" accessibilityLabel="Making your statement" className="mt-item min-h-[48px] items-center justify-center rounded-control bg-primary/80">
                  <ActivityIndicator color={colors.primaryForeground} />
                </View>
              ) : (
                <Button className="mt-item min-h-[48px]" disabled={short} onPress={() => void buy()}>
                  {`Pay ${ugx(quote.fee)} and download`}
                </Button>
              )
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
