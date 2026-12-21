import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  getTreasuryMovements,
  type GetTreasuryMovementsOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { pickRecord } from "@/lib/picked-record";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Movement = GetTreasuryMovementsOutput["movements"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: GetTreasuryMovementsOutput };

export default function TreasuryAccountScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { account } = useLocalSearchParams<{ account?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!account)
        return setState({
          kind: "error",
          message:
            "This account could not be opened. Go back and choose it again.",
        });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({
          kind: "ready",
          data: await getTreasuryMovements({ account }),
        });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load this account's movements",
              "account movements",
            ),
          });
      }
    },
    [account, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: data?.account ?? "Account",
          headerBackTitle: "Treasury",
        }}
      />
      <FlatList
        data={data?.movements ?? []}
        keyExtractor={(row) => row.id}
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
        ListHeaderComponent={
          state.kind === "loading" ? (
            <View accessibilityLabel="Loading movements" className="gap-stack">
              {[0, 1, 2, 3].map((i) => (
                <View key={i} className="min-h-[84px] rounded-card bg-muted" />
              ))}
            </View>
          ) : state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load(false)}>
                Try again
              </Button>
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          data ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">
                Nothing has moved through this account yet. Money in and out
                appears here.
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          data && data.movements.length === 100 ? (
            <Text variant="caption" className="mt-item">
              The newest 100 movements are listed. Older ones, filters and
              printing are on the website.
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
        renderItem={({ item }) => (
          <MovementRow
            movement={item}
            onPress={() => {
              pickRecord({
                kind: "Movement",
                title: item.description,
                owner: data?.account ?? "Treasury account",
                amount: item.amount,
                moneyIn: item.moneyIn,
                at: item.at,
                details: item.details ?? [],
              });
              router.push("/record-detail");
            }}
          />
        )}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function MovementRow({
  movement,
  onPress,
}: {
  movement: Movement;
  onPress: () => void;
}) {
  const tabular = { fontVariant: ["tabular-nums" as const] };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${movement.moneyIn ? "In" : "Out"} ${ugx(movement.amount)}, ${movement.description}, show details`}
      onPress={onPress}
      className="min-h-[64px] rounded-card bg-card p-inset active:opacity-70"
    >
      <View className="flex-row items-start gap-item">
        <Text className="flex-1">{movement.description}</Text>
        <Text className="font-body-semibold" style={tabular}>
          {movement.moneyIn ? "+" : "−"}
          {ugx(movement.amount)}
        </Text>
      </View>
      <Text variant="caption">
        {[
          movement.person,
          movement.otherAccount
            ? `${movement.moneyIn ? "from" : "to"} ${movement.otherAccount}`
            : null,
          movement.reference ? `ref ${movement.reference}` : null,
        ]
          .filter(Boolean)
          .join(", ")}
      </Text>
      <Text variant="caption" style={tabular}>
        {ugandaTime(movement.at)}, balance after {ugx(movement.balanceAfter)}
      </Text>
    </Pressable>
  );
}
