import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError, getProcurementReview, type GetProcurementReviewOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Request = GetProcurementReviewOutput["queue"][number];
type Reviewed = GetProcurementReviewOutput["history"][number];
type Row = { key: string; request: Request } | { key: string; reviewed: Reviewed };
type Tab = "queue" | "history";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: GetProcurementReviewOutput };

const money = (amount: number | null) => (amount === null ? "No amount" : ugx(amount));

export default function ProcurementReviewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("queue");
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await getProcurementReview() });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Procurement Review."
              : error instanceof BackendUnavailableError
                ? "Procurement Review is not available here."
                : "We could not load Procurement Review. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  // Read again on returning to the screen, so a request decided on the website meanwhile is reflected.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const data = state.kind === "ready" ? state.data : null;
  const rows: Row[] = data
    ? tab === "queue"
      ? data.queue.map((request) => ({ key: request.key, request }))
      : data.history.map((reviewed) => ({ key: reviewed.key, reviewed }))
    : [];
  const empty =
    tab === "queue"
      ? { title: "No money requests are waiting", detail: "Meal plans, provider payments and requisitions appear here first." }
      : { title: "No reviewed requests yet", detail: "Decisions made by Procurement appear here." };

  const header = (
    <View>
      {data ? (
        <View className="mb-group">
          <Text variant="caption">Waiting for review</Text>
          <Text
            accessibilityLabel={`${data.waiting} waiting for review`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {data.waiting}
          </Text>
          <Text variant="caption" className="mt-inline">
            Money requests checked by Procurement before an administrator approves
          </Text>
        </View>
      ) : null}
      {data ? (
        <View className="mb-item">
          <Choice
            label="What to show"
            value={tab}
            onChange={setTab}
            options={[
              { value: "queue", label: `In review (${data.queue.length})` },
              { value: "history", label: "Decisions" },
            ]}
          />
        </View>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading Procurement Review" className="gap-item">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[132px] rounded-card bg-muted" />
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
      <Stack.Screen options={{ headerShown: true, title: "Procurement Review", headerBackTitle: "Back" }} />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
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
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          data ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{empty.title}</Text>
              <Text variant="caption" className="mt-inline">
                {empty.detail}
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          data ? (
            <View className="mt-group">
              <Text variant="caption">
                {tab === "history" ? "The 50 newest decisions are listed. " : ""}
                Tap a request that is waiting to clear or reject it. Correcting an amount, vendor accounts, meal-plan
                corrections and quotations are on the website.
              </Text>
              {url ? (
                <Button
                  variant="tinted"
                  className="mt-item min-h-[48px]"
                  onPress={() =>
                    void WebBrowser.openBrowserAsync(url, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(
                      () => undefined,
                    )
                  }
                >
                  Review on the website
                </Button>
              ) : null}
            </View>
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
        renderItem={({ item }) => ("request" in item ? <RequestCard request={item.request} /> : <ReviewedCard reviewed={item.reviewed} />)}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function ReviewLines({ review }: { review: NonNullable<Request["review"]> }) {
  return (
    <View className="mt-item gap-inline">
      <Text variant="caption">
        Reviewed by {review.reviewedBy ?? "Procurement"}
        {review.reviewedAt ? `, ${ugandaTime(review.reviewedAt)}` : ""}
      </Text>
      {review.sentTo ? <Text variant="caption">Sent to {review.sentTo}</Text> : null}
      {review.correctedAmount !== null ? (
        <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
          Amount corrected from {money(review.originalAmount)} to {ugx(review.correctedAmount)}
        </Text>
      ) : null}
      {review.notes ? <Text variant="caption">Observations: {review.notes}</Text> : null}
    </View>
  );
}

function RequestCard({ request }: { request: Request }) {
  const router = useRouter();
  const colors = useThemeColors();
  const decidable = request.canClear || request.canReject;
  const body = (
    <>
      <View className="flex-row items-start gap-item">
        <View className="flex-1">
          <Text className="font-body-semibold">{request.title}</Text>
          <Text variant="caption" className={request.needsAction ? "mt-inline text-destructive" : "mt-inline"}>
            {request.state}
          </Text>
        </View>
        <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
          {money(request.amount)}
        </Text>
      </View>
      {request.description ? (
        <Text variant="caption" className="mt-stack">
          {request.description}
        </Text>
      ) : null}
      <Text variant="caption" className="mt-stack">
        {[request.kind, request.requestedBy, request.department, ugandaTime(request.filedAt)].filter(Boolean).join(", ")}
      </Text>
      {request.sentBack ? (
        <View className="mt-item gap-inline">
          <Text variant="caption">
            Sent back{request.sentBack.by ? ` by ${request.sentBack.by}` : ""}
            {request.sentBack.at ? `, ${ugandaTime(request.sentBack.at)}` : ""}
            {request.sentBack.times > 1 ? ` (${request.sentBack.times} times)` : ""}
          </Text>
          <Text variant="caption">What to change: {request.sentBack.reason ?? "See the administrator's instructions"}</Text>
        </View>
      ) : null}
      {request.review ? <ReviewLines review={request.review} /> : null}
      {request.review ? (
        <Text variant="caption" className="mt-stack">
          Now: {request.stage}
        </Text>
      ) : null}
      {request.onWebsite && !request.needsVendor ? (
        <Text variant="caption" className="mt-item">
          {request.onWebsite}
        </Text>
      ) : null}
      {decidable ? (
        <View className="mt-item flex-row items-center gap-stack">
          <Text className="flex-1 font-body-medium text-primary">
            {request.canClear || request.needsVendor ? "Clear or reject" : "Reject"}
          </Text>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
        </View>
      ) : null}
    </>
  );
  if (!decidable)
    return (
      <View
        accessible
        accessibilityLabel={`${request.title}, ${money(request.amount)}, ${request.state}`}
        className="rounded-card bg-card p-inset"
      >
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Decide ${request.title}, ${money(request.amount)}, ${request.state}`}
      onPress={() => router.push({ pathname: "/procurement-review-decide", params: { item: JSON.stringify(request) } })}
      className="rounded-card bg-card p-inset active:bg-secondary"
    >
      {body}
    </Pressable>
  );
}

function ReviewedCard({ reviewed }: { reviewed: Reviewed }) {
  return (
    <View
      accessible
      accessibilityLabel={`${reviewed.title}, ${money(reviewed.amount)}, ${reviewed.state}`}
      className="rounded-card bg-card p-inset"
    >
      <View className="flex-row items-start gap-item">
        <View className="flex-1">
          <Text className="font-body-semibold">{reviewed.title}</Text>
          <Text variant="caption" className={reviewed.cleared ? "mt-inline" : "mt-inline text-destructive"}>
            {reviewed.state}
          </Text>
        </View>
        <Text className="font-body-semibold" style={{ fontVariant: ["tabular-nums"] }}>
          {money(reviewed.amount)}
        </Text>
      </View>
      {reviewed.requestedBy ? (
        <Text variant="caption" className="mt-stack">
          {reviewed.requestedBy}
        </Text>
      ) : null}
      <ReviewLines review={reviewed.review} />
      <Text variant="caption" className="mt-stack">
        Now: {reviewed.stage}
      </Text>
    </View>
  );
}
