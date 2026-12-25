import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getLoanTracker, type GetLoanTrackerOutput } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { loanTypeName } from "@/lib/loan-names";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Desk = GetLoanTrackerOutput;
type Tab = "loans" | "due" | "paid";
type Row = { key: string; loanId: string; title: string; detail: string; amount: number; late: boolean; label: string };
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };


/** The administrators' loan tracker: every active loan, what is due next, and the newest repayments. */
export default function LoanTrackerScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("loans");
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getLoanTracker() });
        loaded.current = true;
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the loans", "Loan Tracker") });
      }
    },
    [recheckSession],
  );
  // Coming back from a loan shows what was just done there.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(loaded.current);
    }, [load, ready]),
  );
  useDoorbell("loan_repayment_requests_changed", () => {
    if (ready) void load(true);
  });

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const rows: Row[] = !desk
    ? []
    : tab === "loans"
      ? desk.loans.map((loan) => ({
          key: loan.id,
          loanId: loan.id,
          title: loan.borrower,
          detail: loan.overdue > 0 ? `${loan.overdue} late, ${ugx(loan.nextAmount)} was due ${dayLabel(loan.nextDue ?? "")}` : loan.nextDue ? `Next ${ugx(loan.nextAmount)} on ${dayLabel(loan.nextDue)}` : loanTypeName(loan.type),
          amount: loan.owed,
          late: loan.overdue > 0,
          label: `${loan.borrower}, owes ${ugx(loan.owed)}`,
        }))
      : tab === "due"
        ? desk.upcoming.map((item) => ({
            key: item.id,
            loanId: item.loanId,
            title: item.borrower,
            detail: `Installment ${item.installment}, ${item.overdue ? "was due" : "due"} ${dayLabel(item.dueDate)}`,
            amount: item.amount,
            late: item.overdue,
            label: `${item.borrower}, ${ugx(item.amount)} ${item.overdue ? "overdue since" : "due"} ${dayLabel(item.dueDate)}`,
          }))
        : desk.repayments.map((item) => ({
            key: item.id,
            loanId: item.loanId,
            title: item.borrower,
            detail: `Installment ${item.installment}, ${dayLabel(item.paidDate)}, ${item.source}`,
            amount: item.amount,
            late: false,
            label: `${item.borrower} paid ${ugx(item.amount)} on ${dayLabel(item.paidDate)}`,
          }));
  const empty = tab === "loans" ? "No loan is open right now." : tab === "due" ? "No repayment is waiting." : "No repayment has been recorded yet.";

  const header = (
    <View className="mb-item">
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the loans" className="gap-stack">
          <View className="min-h-[120px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
          <View className="min-h-[64px] rounded-card bg-muted" />
        </View>
      ) : state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : desk ? (
        <>
          <Text variant="caption">Owed on {desk.summary.loans === 1 ? "1 open loan" : `${desk.summary.loans} open loans`}</Text>
          <Text className="font-display text-foreground" style={{ fontSize: 34, lineHeight: 42 }}>
            {ugx(desk.summary.owed)}
          </Text>
          <View className="mt-item flex-row gap-item">
            <Fact label={desk.summary.overdue === 1 ? "1 installment late" : `${desk.summary.overdue} installments late`} value={ugx(desk.summary.overdueAmount)} warn={desk.summary.overdue > 0} />
            <Fact label="Due in 7 days" value={ugx(desk.summary.dueThisWeek)} warn={false} />
          </View>
          <View accessibilityRole="tablist" className="mt-group flex-row gap-stack">
            <TabButton label="Loans" selected={tab === "loans"} onPress={() => setTab("loans")} />
            <TabButton label="Due next" selected={tab === "due"} onPress={() => setTab("due")} />
            <TabButton label="Paid" selected={tab === "paid"} onPress={() => setTab("paid")} />
          </View>
        </>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Loan Tracker", headerBackTitle: "Back" }} />
      <FlatList
        data={rows}
        keyExtractor={(row) => `${tab}-${row.key}`}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              void load(true).finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          desk ? (
            <Text variant="caption" className="py-group text-center">
              {empty}
            </Text>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.label}. Open loan`}
            onPress={() => router.push({ pathname: "/loan-tracker-loan", params: { id: item.loanId } })}
            className="min-h-[64px] flex-row items-center gap-item border-b-hairline border-border py-stack active:opacity-60"
          >
            <View className="flex-1">
              <Text numberOfLines={1} className="font-body-semibold">
                {item.title}
              </Text>
              <Text numberOfLines={1} variant="caption" className={item.late ? "text-destructive" : ""}>
                {item.detail}
              </Text>
            </View>
            <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
              {ugx(item.amount)}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn: boolean }) {
  return (
    <View className="flex-1 rounded-card bg-card p-inset">
      <Text className={warn ? "font-body-semibold text-destructive" : "font-body-semibold"} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Text variant="caption" className="mt-inline">
        {label}
      </Text>
    </View>
  );
}

function TabButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-[44px] flex-1 items-center justify-center rounded-full active:opacity-70 ${selected ? "bg-primary" : "bg-muted"}`}
    >
      <Text className={selected ? "font-body-semibold text-primary-foreground" : "font-body-semibold text-foreground"}>{label}</Text>
    </Pressable>
  );
}
