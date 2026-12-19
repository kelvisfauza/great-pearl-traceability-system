import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError, listAssessmentApprovals, type ListAssessmentApprovalsOutput } from "@/lib/api.gen";
import { kg, shortDay, ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Waiting = ListAssessmentApprovalsOutput["waiting"][number];
type Reviewed = ListAssessmentApprovalsOutput["reviewed"][number];
type Row = { kind: "waiting"; item: Waiting } | { kind: "reviewed"; item: Reviewed };
type Tab = "waiting" | "reviewed";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; list: ListAssessmentApprovalsOutput };

function readings(item: Waiting): string {
  return [
    item.moisture === null ? null : `Moisture ${item.moisture}%`,
    item.group1 === null ? null : `G1 ${item.group1}%`,
    item.group2 === null ? null : `G2 ${item.group2}%`,
    item.outturn === null ? null : `Outturn ${item.outturn}%`,
  ]
    .filter(Boolean)
    .join(", ");
}

export default function QualityApprovalsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("waiting");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        const list = await listAssessmentApprovals();
        if (mine !== request.current) return;
        setState({ kind: "ready", list });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Quality Control."
              : error instanceof BackendUnavailableError
                ? "Quality approvals are not available here."
                : "We could not load the approvals. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  // Read on opening and again on returning from a review, so a decided assessment leaves the list.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void load(visited.current);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const list = state.kind === "ready" ? state.list : null;
  const allowed = list?.canApprove === true;
  const rows: Row[] = !list
    ? []
    : tab === "waiting"
      ? list.waiting.map((item) => ({ kind: "waiting", item }))
      : list.reviewed.map((item) => ({ kind: "reviewed", item }));

  const header = (
    <View>
      {list && !allowed ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Only the Head of Quality reviews assessments</Text>
          <Text variant="caption" className="mt-inline">
            Assessments you send for approval are decided by the Head of Quality, a manager or an administrator.
          </Text>
        </View>
      ) : null}
      {allowed && list ? (
        <>
          <View className="mb-group">
            <Text variant="caption">Waiting for your approval</Text>
            <Text
              accessibilityLabel={`Waiting for your approval ${list.waiting.length}`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {list.waiting.length} {list.waiting.length === 1 ? "assessment" : "assessments"}
            </Text>
          </View>
          <View className="mb-item">
            <Choice
              label="Which list"
              value={tab}
              onChange={setTab}
              options={[
                { value: "waiting", label: `Waiting (${list.waiting.length})` },
                { value: "reviewed", label: "Reviewed" },
              ]}
            />
          </View>
        </>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading approvals" className="gap-stack">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[88px] rounded-card bg-muted" />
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
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Approve assessments", headerBackTitle: "Quality" }} />
      <FlatList
        data={rows}
        keyExtractor={(row) => `${row.kind}-${row.item.id}`}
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
          allowed ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                {tab === "waiting" ? "Nothing is waiting for your approval" : "No reviews recorded yet"}
              </Text>
              <Text variant="caption" className="mt-inline">
                {tab === "waiting"
                  ? "Assessments sent by Quality staff appear here."
                  : "Assessments you approve or reject appear here."}
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          allowed ? (
            <Text variant="caption" className="mt-group">
              {tab === "reviewed" ? "The 30 newest reviews are listed. " : ""}
              The stamped analysis form and the receipt note are opened and printed on the website.
            </Text>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderItem={({ item: row, index }) => {
          const shape = `min-h-[88px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === rows.length - 1 ? "rounded-b-card" : ""}`;
          if (row.kind === "waiting") {
            const item = row.item;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Review ${item.supplier}, batch ${item.batchNumber}, ${ugx(item.submittedPricePerKg)} per kg`}
                onPress={() => router.push({ pathname: "/quality-approve", params: { id: item.id } })}
                className={`${shape} active:bg-secondary`}
              >
                <View className="flex-1">
                  <Text numberOfLines={2} className="font-body-medium">
                    {item.supplier}
                  </Text>
                  <Text variant="caption" numberOfLines={1} className="mt-inline">
                    {[item.coffeeType, item.batchNumber, item.kilograms === null ? null : kg(item.kilograms)]
                      .filter(Boolean)
                      .join(", ")}
                  </Text>
                  <Text variant="caption">{readings(item)}</Text>
                  <Text variant="caption" className={item.rejectedLot ? "font-body-semibold text-destructive" : ""}>
                    {item.rejectedLot ? "Over a rejection limit, " : ""}
                    {shortDay(item.assessedOn)}, by {item.assessedBy}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body-semibold">{ugx(item.submittedPricePerKg)}</Text>
                  <Text variant="caption">per kg</Text>
                </View>
                <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
              </Pressable>
            );
          }
          const item = row.item;
          const changed =
            item.approvedPricePerKg !== null &&
            item.submittedPricePerKg !== null &&
            item.approvedPricePerKg !== item.submittedPricePerKg;
          return (
            <View accessible accessibilityLabel={`Batch ${item.batchNumber}, ${item.action}`} className={shape}>
              <View className="flex-1">
                <Text className="font-body-medium">Batch {item.batchNumber || "not recorded"}</Text>
                <Text variant="caption" className={`mt-inline ${item.rejected ? "font-body-semibold text-destructive" : ""}`}>
                  {item.action}, {ugandaTime(item.at)}, by {item.reviewer}
                </Text>
                {changed && item.submittedPricePerKg !== null ? (
                  <Text variant="caption">Submitted at {ugx(item.submittedPricePerKg)}</Text>
                ) : null}
                {item.notes ? (
                  <Text variant="caption" numberOfLines={3}>
                    {item.notes}
                  </Text>
                ) : null}
              </View>
              <View className="items-end">
                {item.approvedPricePerKg === null ? (
                  <Text variant="caption">No price</Text>
                ) : (
                  <>
                    <Text className="font-body-semibold">{ugx(item.approvedPricePerKg)}</Text>
                    <Text variant="caption">per kg</Text>
                  </>
                )}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}
