import { Redirect, Stack, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMyLoans, type GetMyLoansOutput } from "@/lib/api.gen";
import { brand } from "@/lib/brand";
import { dayLabel, ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetMyLoansOutput;
type Loan = Desk["loans"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

export default function VaultLoansScreen() {
  const { ready, open, touch, failure, router } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getMyLoans() });
    } catch (error) {
      const message = failure(error, "load your loans");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  // Refetched each time the screen comes back, so a loan just asked for shows at once.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load();
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const owed = desk ? desk.loans.filter((loan) => loan.open).reduce((sum, loan) => sum + loan.remaining, 0) : 0;
  const openSite = () => {
    if (desk) void WebBrowser.openBrowserAsync(desk.website, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(() => undefined);
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your loans" className="gap-stack">
          <View className="min-h-[96px] rounded-card bg-muted" />
          <View className="min-h-[120px] rounded-card bg-muted" />
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button
            className="mt-item"
            onPress={() => {
              setState({ kind: "loading" });
              void load();
            }}
          >
            Try again
          </Button>
        </View>
      ) : null}
      {desk ? (
        <>
          <Text variant="caption">You owe on your loans</Text>
          <Text accessibilityLabel={`You owe on your loans ${ugx(owed)}`} className="mt-inline font-display text-foreground" style={{ fontSize: 36, lineHeight: 44 }}>
            {ugx(owed)}
          </Text>
          <Button className="mt-item min-h-[48px]" onPress={() => router.push("/vault-loan-request")}>
            Ask for a loan
          </Button>
          <Button variant="tinted" className="mt-stack min-h-[48px]" accessibilityLabel="More loan services, opens the website" onPress={openSite}>
            More on the website
          </Button>
          <Text variant="caption" className="mt-inline">
            Repaying by mobile money or with overdraft, top-ups, the Employee Business Loan and guarantor replies are done on the website, which asks for your vault PIN again.
          </Text>
          {desk.guaranteeing.length > 0 ? (
            <View className="mt-group">
              <Text accessibilityRole="header" className="mb-stack font-body-semibold text-lg">
                Loans you guarantee
              </Text>
              <View className="rounded-card bg-card px-inset">
                {desk.guaranteeing.map((entry, index) => (
                  <View key={entry.id} className={`min-h-[56px] flex-row items-center gap-item py-stack ${index === 0 ? "" : "border-t-hairline border-border"}`}>
                    <View className="flex-1">
                      <Text numberOfLines={1}>{entry.borrower}</Text>
                      <Text variant="caption">{entry.stateLabel}</Text>
                    </View>
                    <Text className="font-body-medium">{ugx(entry.remaining > 0 ? entry.remaining : entry.amount)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
            Your loans
          </Text>
        </>
      ) : null}
    </View>
  );

  const card = (loan: Loan) => {
    const isOpen = expanded === loan.id;
    return (
      <View className="mb-item rounded-card bg-card p-inset">
        <View className="flex-row items-start gap-item">
          <View className="flex-1">
            <Text className="font-body-semibold">{loan.kind}</Text>
            <Text variant="caption">
              {loan.stateLabel} · asked {ugandaTime(loan.requestedAt)}
            </Text>
          </View>
          <Text className="font-body-semibold">{ugx(loan.amount)}</Text>
        </View>
        {loan.open ? (
          <View className="mt-stack">
            <Text>
              Still owed: {ugx(loan.remaining)} of {ugx(loan.totalRepayable)}
            </Text>
            {loan.nextDue ? (
              <Text className={loan.overdue > 0 ? "text-destructive" : ""}>
                {loan.overdue > 0 ? `${loan.overdue} installment${loan.overdue === 1 ? "" : "s"} late. ` : ""}Next: {ugx(loan.nextDue.amount)} on {dayLabel(loan.nextDue.due)}
              </Text>
            ) : null}
            {loan.guarantor ? <Text variant="caption">Guarantor: {loan.guarantor}</Text> : null}
            <Button className="mt-stack min-h-[48px]" accessibilityLabel={`Repay ${loan.kind} from wallet`} onPress={() => router.push({ pathname: "/vault-loan-repay", params: { id: loan.id } })}>
              Repay from wallet
            </Button>
            {loan.installments.length > 0 ? (
              <Button variant="ghost" className="mt-stack min-h-[44px]" accessibilityState={{ expanded: isOpen }} onPress={() => setExpanded(isOpen ? null : loan.id)}>
                {isOpen ? "Hide installments" : `Show ${loan.installments.length} installments`}
              </Button>
            ) : null}
            {isOpen
              ? loan.installments.map((entry) => (
                  <View key={entry.number} className="min-h-[44px] flex-row items-center gap-item border-t-hairline border-border py-inline">
                    <View className="flex-1">
                      <Text>
                        {entry.number}. {dayLabel(entry.due)}
                      </Text>
                      <Text variant="caption">{entry.state === "paid" ? "Paid" : entry.amountPaid > 0 ? `${ugx(entry.amountPaid)} paid so far` : entry.state === "overdue" ? "Late" : "Not yet due"}</Text>
                    </View>
                    <Text className="font-body-medium" style={{ fontVariant: ["tabular-nums"] }}>
                      {ugx(entry.amountDue)}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View className="flex-1 bg-background" onTouchStart={touch}>
      <Stack.Screen options={{ headerShown: true, title: "Loans", headerBackTitle: "Vault" }} />
      <FlatList
        data={desk?.loans ?? []}
        keyExtractor={(loan) => loan.id}
        extraData={expanded}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
        ListHeaderComponent={header}
        ListEmptyComponent={desk ? <Text variant="caption">You have not taken a loan yet. A loan you ask for shows here.</Text> : undefined}
        renderItem={({ item }) => card(item)}
      />
    </View>
  );
}
