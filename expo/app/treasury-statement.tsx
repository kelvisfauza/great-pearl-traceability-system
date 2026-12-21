import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  getTreasuryStatement,
  type GetTreasuryStatementOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { pickRecord } from "@/lib/picked-record";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Statement = GetTreasuryStatementOutput;
type Line = Statement["lines"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: Statement };
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function TreasuryStatementScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { staff } = useLocalSearchParams<{ staff?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [older, setOlder] = useState<"idle" | "busy" | "failed">("idle");
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!staff)
        return setState({
          kind: "error",
          message:
            "This statement could not be opened. Go back and choose the person again.",
        });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({
          kind: "ready",
          data: await getTreasuryStatement({ staff }),
        });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load this statement",
              "staff statements",
            ),
          });
      }
    },
    [staff, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;
  const term = search.trim().toLowerCase();
  const shown = (data?.lines ?? []).filter(
    (l) =>
      !term ||
      `${l.title} ${l.type} ${l.reference ?? ""}`.toLowerCase().includes(term),
  );

  const loadOlder = async () => {
    if (!data || !staff || older === "busy") return;
    setOlder("busy");
    try {
      const next = await getTreasuryStatement({
        staff,
        skip: data.lines.length,
      });
      const have = new Set(data.lines.map((l) => l.id));
      setState({
        kind: "ready",
        data: {
          ...next,
          lines: [...data.lines, ...next.lines.filter((l) => !have.has(l.id))],
        },
      });
      setOlder("idle");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setOlder("failed");
    }
  };

  const open = (line: Line) => {
    pickRecord({
      kind: "Transaction",
      title: line.title,
      owner: data?.name ?? "Staff wallet",
      amount: line.amount,
      moneyIn: line.moneyIn,
      at: line.at,
      details: line.details,
    });
    router.push("/record-detail");
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: data?.name ?? "Statement",
            headerBackTitle: "Staff",
          }}
        />
        <FlatList
          data={shown}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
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
            <View>
              {state.kind === "loading" ? (
                <View
                  accessibilityLabel="Loading the statement"
                  className="gap-stack"
                >
                  <View className="min-h-[150px] rounded-card bg-muted" />
                  {[0, 1, 2].map((i) => (
                    <View
                      key={i}
                      className="min-h-[76px] rounded-card bg-muted"
                    />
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
              {data ? (
                <View>
                  <BrandBanner>
                    <Text className="text-sm text-brand-gold">
                      Wallet balance
                    </Text>
                    <Text
                      accessibilityLabel={`Wallet balance ${ugx(data.balance)}`}
                      className="mt-inline font-display text-brand-cream"
                      style={{ fontSize: 34, lineHeight: 42, ...tabular }}
                    >
                      {ugx(data.balance)}
                    </Text>
                    <Text
                      className="mt-stack text-sm text-brand-cream/80"
                      style={{ maxWidth: 240 }}
                    >
                      {[
                        data.department,
                        data.walletAccount,
                        data.blocked ? "Blocked" : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || data.name}
                    </Text>
                  </BrandBanner>
                  <View className="mt-item flex-row gap-item">
                    <View className="flex-1 rounded-card bg-card p-inset">
                      <Text variant="caption">Money in</Text>
                      <Text className="font-body-semibold" style={tabular}>
                        {ugx(data.moneyIn)}
                      </Text>
                    </View>
                    <View className="flex-1 rounded-card bg-card p-inset">
                      <Text variant="caption">Money out</Text>
                      <Text className="font-body-semibold" style={tabular}>
                        {ugx(data.moneyOut)}
                      </Text>
                    </View>
                  </View>
                  <Text variant="caption" className="mt-item">
                    {data.count.toLocaleString("en-US")}{" "}
                    {data.count === 1 ? "transaction" : "transactions"} in all.
                    Tap one for its details.
                  </Text>
                  {data.count > 0 ? (
                    <Input
                      accessibilityLabel="Search transactions"
                      placeholder="Search description, type or reference"
                      value={search}
                      onChangeText={setSearch}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="search"
                      className="my-item"
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            data ? (
              <View className="mt-item rounded-card bg-card p-inset">
                <Text>
                  {term
                    ? "No listed transaction matches this search."
                    : "No money has moved through this wallet yet."}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            data?.more ? (
              <View className="mt-item">
                {older === "failed" ? (
                  <Text variant="caption" className="mb-stack text-destructive">
                    We could not load older transactions. Check your connection
                    and try again.
                  </Text>
                ) : null}
                {older === "busy" ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Button
                    variant="tinted"
                    className="min-h-[48px]"
                    onPress={() => void loadOlder()}
                  >
                    Show older transactions
                  </Button>
                )}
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
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.moneyIn ? "In" : "Out"} ${ugx(item.amount)}, ${item.title}, show details`}
              onPress={() => open(item)}
              className="min-h-[64px] rounded-card bg-card p-inset active:opacity-70"
            >
              <View className="flex-row items-start gap-item">
                <Text className="flex-1">{item.title}</Text>
                <Text
                  className={`font-body-semibold ${item.moneyIn ? "" : "text-destructive"}`}
                  style={tabular}
                >
                  {item.moneyIn ? "+" : "−"}
                  {ugx(item.amount)}
                </Text>
              </View>
              <Text variant="caption">{item.type}</Text>
              <Text variant="caption" style={tabular}>
                {ugandaDateTime(item.at)}, balance after{" "}
                {ugx(item.balanceAfter)}
              </Text>
            </Pressable>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
