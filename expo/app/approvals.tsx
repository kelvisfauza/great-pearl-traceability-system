import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApprovalTracker } from "@/components/approvals/ApprovalTracker";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError } from "@/lib/api.gen";
import { loadApprovals, useApprovals } from "@/lib/approvals-store";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

export default function ApprovalsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const approvals = useApprovals();
  const [refreshing, setRefreshing] = useState(false);
  // Waiting for this person, or already approved by them and followed until the money is released.
  const [tab, setTab] = useState<"awaiting" | "tracker">("awaiting");
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      try {
        await loadApprovals(quiet);
      } catch (error) {
        // An account disabled or signed out elsewhere goes back through the sign-in checks.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) void recheckSession();
      }
    },
    [recheckSession],
  );

  // Read again each time the screen is returned to, so a request decided elsewhere drops off.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load(true);
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const items = approvals.kind === "ready" ? approvals.items : [];
  const tabs = (
    <Choice
      label="Which requests to show"
      value={tab}
      onChange={setTab}
      options={[
        { value: "awaiting", label: items.length > 0 ? `Awaiting approval (${items.length})` : "Awaiting approval" },
        { value: "tracker", label: "Approval tracker" },
      ]}
    />
  );
  const status =
    approvals.kind === "loading" || approvals.kind === "idle" ? (
      <View accessibilityLabel="Loading requests" className="gap-stack">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="min-h-[72px] rounded-card bg-muted" />
        ))}
      </View>
    ) : approvals.kind === "error" ? (
      <View className="rounded-card bg-card p-inset">
        <Text>{approvals.message}</Text>
        <Button className="mt-item" onPress={() => void load(false)}>
          Try again
        </Button>
      </View>
    ) : null;
  const header = (
    <View className="mb-item gap-item">
      {tabs}
      {status}
    </View>
  );

  if (tab === "tracker") {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Approvals", headerBackTitle: "Home" }} />
        <ApprovalTracker tabs={tabs} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Approvals", headerBackTitle: "Home" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.ref}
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
          approvals.kind === "ready" ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">Nothing is waiting for your decision</Text>
              <Text variant="caption" className="mt-inline">
                New requests appear here as soon as they reach you. The ones you approved are in the Approval tracker.
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          approvals.kind === "ready" ? (
            <Text variant="caption" className="mt-group">
              Edit requests are decided on the website, and a loan's terms are changed there.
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
        renderItem={({ item, index }) => {
          const last = index === items.length - 1;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, from ${item.requestedBy}`}
              onPress={() => router.push({ pathname: "/approval", params: { ref: item.ref } })}
              className={`min-h-[72px] flex-row items-center gap-item bg-card px-inset py-item active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
            >
              <View className="flex-1">
                <Text numberOfLines={2} className="font-body-medium">
                  {item.title}
                </Text>
                <Text variant="caption" numberOfLines={1} className="mt-inline">
                  {item.requestedBy}
                </Text>
                <Text variant="caption" numberOfLines={1}>
                  {item.stage}
                  {item.submittedAt ? `, ${ugandaTime(item.submittedAt)}` : ""}
                </Text>
              </View>
              {item.amount !== null ? <Text className="font-body-semibold">{ugx(item.amount)}</Text> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
