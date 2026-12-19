import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { decideChristmasGift, getChristmasGifts, type GetChristmasGiftsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Desk = GetChristmasGiftsOutput;
type Award = Desk["awards"][number];
type Voucher = NonNullable<Desk["vouchers"]>[number];
type Decision = "approve" | "reject";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

export default function ChristmasGiftsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  // The gift a decision is being confirmed for; approving or rejecting cannot be undone, so it is asked once.
  const [asking, setAsking] = useState<{ id: string; decision: Decision } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getChristmasGifts() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the Christmas gifts", "Christmas Gifts") });
      }
    },
    [recheckSession],
  );

  // Coming back from an assessment shows it in the list straight away.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(false);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const manages = desk ? desk.canAssess || desk.canDecide : false;

  const decide = async (award: Award, decision: Decision) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await decideChristmasGift({ awardId: award.id, decision, seenAmount: award.amount });
      if (answer.ok) {
        success();
        setNotice(answer.message);
      } else setProblem(answer.message);
      setAsking(null);
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(`${failureWords(error, "save your decision", "Christmas Gifts")} Check the list before deciding again.`);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading Christmas gifts" className="gap-item">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {desk?.myGift ? (
        <View className="mb-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">My Christmas gift</Text>
          <Text className="mt-inline">{desk.myGift.state}</Text>
          {desk.myGift.amount !== null ? <Text variant="caption">{ugx(desk.myGift.amount)}</Text> : null}
          <Text variant="caption" className="mt-inline">
            Gifts are for 2026 performance. An approved gift is opened from your gift box on the website.
          </Text>
        </View>
      ) : null}
      {desk && manages ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">How a gift is approved</Text>
          <Text variant="caption" className="mt-inline">
            An Administrator assesses the employee's 2026 performance. A different approver then approves it here. The wallet is credited only when the employee opens the gift.
          </Text>
          {desk.canAssess ? (
            <Button className="mt-item min-h-[48px]" onPress={() => router.push("/christmas-gift-assess")}>
              Assess an employee
            </Button>
          ) : null}
        </View>
      ) : null}
      {notice ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text>{notice}</Text>
        </View>
      ) : null}
      {problem ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text accessibilityRole="alert" className="text-destructive">
            {problem}
          </Text>
        </View>
      ) : null}
      {desk && manages ? (
        <Text accessibilityRole="header" className="mb-item mt-group font-body-semibold text-lg">
          Assessments
        </Text>
      ) : null}
    </View>
  );

  const vouchers = desk?.vouchers ?? null;
  const footer =
    desk && vouchers ? (
      <View>
        <Text accessibilityRole="header" className="mt-group font-body-semibold text-lg">
          Saved 2026 vouchers
        </Text>
        <Text variant="caption" className="mb-item mt-inline">
          Earlier voucher records, for review only. They are not paid from here: each employee still needs an assessment and an approval above.
        </Text>
        {vouchers.length === 0 ? (
          <View className="rounded-card bg-card p-inset">
            <Text variant="caption">No saved 2026 vouchers.</Text>
          </View>
        ) : (
          <View className="gap-stack">
            <Text variant="caption">
              {vouchers.length} vouchers · {ugx(vouchers.reduce((sum, voucher) => sum + voucher.amount, 0))} in total
            </Text>
            {vouchers.map((voucher) => (
              <VoucherRow
                key={voucher.id}
                voucher={voucher}
                onAssess={() => router.push({ pathname: "/christmas-gift-assess", params: { employeeId: voucher.employeeId } })}
              />
            ))}
          </View>
        )}
      </View>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Christmas Gifts", headerBackTitle: "Back" }} />
      <FlatList
        data={desk?.awards ?? []}
        keyExtractor={(award) => award.id}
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
        ListFooterComponent={footer}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          desk && manages ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">
                {desk.canAssess
                  ? "No 2026 assessments have been sent yet. Assess an employee and it appears here for approval."
                  : "No 2026 assessments have been sent yet. They appear here for your approval once an Administrator sends one."}
              </Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        renderItem={({ item }) => (
          <AwardCard
            award={item}
            asking={asking?.id === item.id ? asking.decision : null}
            busy={busy}
            onAsk={(decision) => {
              setProblem(null);
              setNotice(null);
              setAsking(decision ? { id: item.id, decision } : null);
            }}
            onConfirm={(decision) => void decide(item, decision)}
          />
        )}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function AwardCard({
  award,
  asking,
  busy,
  onAsk,
  onConfirm,
}: {
  award: Award;
  asking: Decision | null;
  busy: boolean;
  onAsk: (decision: Decision | null) => void;
  onConfirm: (decision: Decision) => void;
}) {
  return (
    <View className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">{award.employee}</Text>
        <Text className="font-body-semibold">{ugx(award.amount)}</Text>
      </View>
      <Text variant="caption" className={award.waiting ? "mt-inline text-foreground" : "mt-inline"}>
        {award.score}% · {award.state}
      </Text>
      <Text className="mt-stack">{award.evidence}</Text>
      <Text variant="caption" className="mt-inline">
        Assessed by {award.assessedBy}
      </Text>
      {award.reference ? <Text variant="caption">Wallet reference {award.reference}</Text> : null}
      {award.waiting && !award.canDecide && award.whyNot ? (
        <Text variant="caption" className="mt-stack">
          {award.whyNot}
        </Text>
      ) : null}
      {award.canDecide && !asking ? (
        <View className="mt-item flex-row gap-item">
          <Button accessibilityLabel={`Approve gift for ${award.employee}`} className="min-h-[48px] flex-1" disabled={busy} onPress={() => onAsk("approve")}>
            Approve
          </Button>
          <Button accessibilityLabel={`Reject gift for ${award.employee}`} variant="tinted" className="min-h-[48px] flex-1" disabled={busy} onPress={() => onAsk("reject")}>
            Reject
          </Button>
        </View>
      ) : null}
      {award.canDecide && asking ? (
        <View className="mt-item">
          <Text>
            {asking === "approve"
              ? `Approve ${ugx(award.amount)} for ${award.employee}? This cannot be undone. The wallet is credited when they open the gift.`
              : `Reject the gift for ${award.employee}? This cannot be undone and nothing will be paid.`}
          </Text>
          <View className="mt-item flex-row gap-item">
            <Button className={`min-h-[48px] flex-1 ${busy ? "opacity-50" : ""}`} disabled={busy} onPress={() => onConfirm(asking)}>
              {busy ? "Saving…" : asking === "approve" ? "Yes, approve" : "Yes, reject"}
            </Button>
            <Button variant="tinted" className="min-h-[48px] flex-1" disabled={busy} onPress={() => onAsk(null)}>
              Cancel
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function VoucherRow({ voucher, onAssess }: { voucher: Voucher; onAssess: () => void }) {
  return (
    <View className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">
          {voucher.rank}. {voucher.employee}
        </Text>
        <Text variant="caption">{voucher.assessed ? "Assessment sent" : "Not assessed"}</Text>
      </View>
      <Text variant="caption" className="mt-inline">
        Saved score {voucher.score}% · {ugx(voucher.amount)} · not paid
      </Text>
      {voucher.canAssess ? (
        <Button accessibilityLabel={`Assess ${voucher.employee}`} variant="tinted" className="mt-item min-h-[48px]" onPress={onAssess}>
          Assess
        </Button>
      ) : null}
    </View>
  );
}
