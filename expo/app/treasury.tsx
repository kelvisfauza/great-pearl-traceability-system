import {
  Redirect,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getTreasury, type GetTreasuryOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Account = GetTreasuryOutput["accounts"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetTreasuryOutput };
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function TreasuryScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getTreasury() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(error, "load the Treasury", "the Treasury"),
          });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      // Returning from funding or moving money shows the new balances.
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the Treasury" className="gap-item">
          {[0, 1, 2].map((i) => (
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
      {desk ? (
        <View className="gap-item">
          <View>
            <Text variant="caption">Account total</Text>
            <Text
              accessibilityLabel={`Account total ${ugx(desk.accountTotal)}`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {ugx(desk.accountTotal)}
            </Text>
          </View>
          {desk.alerts.length > 0 ? (
            <View
              accessibilityRole="alert"
              className="rounded-card bg-card p-inset"
            >
              <Text className="font-body-semibold text-destructive">
                {desk.alerts.length} open{" "}
                {desk.alerts.length === 1 ? "alert" : "alerts"}
              </Text>
              {desk.alerts.slice(0, 5).map((alert) => (
                <View key={alert.id} className="mt-stack">
                  <Text>{alert.message || alert.account}</Text>
                  <Text variant="caption">
                    {alert.account}, {ugandaTime(alert.at)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">Money with providers</Text>
            <Line label="Yo Payments (recorded)" value={ugx(desk.yoBalance)} />
            <Line
              label="GosentePay (recorded)"
              value={ugx(desk.gosenteBalance)}
            />
            <Line label="Cash at Bank" value={ugx(desk.bankBalance)} />
            <Line
              label="Providers minus accounts"
              value={ugx(desk.difference)}
            />
            {desk.yoSyncedAt ? (
              <Text variant="caption" className="mt-stack">
                Yo figure read {ugandaTime(desk.yoSyncedAt)}
              </Text>
            ) : null}
          </View>
          {desk.canAct ? (
            <View className="flex-row gap-item">
              <Button
                className="min-h-[48px] flex-1"
                onPress={() =>
                  router.push({
                    pathname: "/treasury-act",
                    params: { kind: "fund" },
                  })
                }
              >
                Fund account
              </Button>
              <Button
                variant="tinted"
                className="min-h-[48px] flex-1"
                onPress={() =>
                  router.push({
                    pathname: "/treasury-act",
                    params: { kind: "move" },
                  })
                }
              >
                Move money
              </Button>
            </View>
          ) : null}
          {desk.canSeeStatements ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Staff statements"
              onPress={() => router.push("/treasury-staff")}
              className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:opacity-70"
            >
              <View className="flex-1">
                <Text className="font-body-semibold">Staff statements</Text>
                <Text variant="caption">
                  Choose a staff member to see their wallet and every
                  transaction.
                </Text>
              </View>
              <SymbolView
                {...symbolProps("chevron.right")}
                size={16}
                tintColor={colors.mutedForeground}
              />
            </Pressable>
          ) : null}
          {desk.canSeeStatements ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Wallet operations"
              onPress={() => router.push("/wallet-ops")}
              className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:opacity-70"
            >
              <View className="flex-1">
                <Text className="font-body-semibold">Wallet operations</Text>
                <Text variant="caption">
                  Credit, debit, transfer or withdraw from a staff member's
                  wallet.
                </Text>
              </View>
              <SymbolView
                {...symbolProps("chevron.right")}
                size={16}
                tintColor={colors.mutedForeground}
              />
            </Pressable>
          ) : null}
          <Text className="mt-stack font-body-semibold">Accounts</Text>
          {desk.canSeeMovements ? (
            <Text variant="caption">
              Tap an account for its movements, then a movement for its details.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Treasury",
          headerBackTitle: "Back",
        }}
      />
      <FlatList
        data={desk?.accounts ?? []}
        keyExtractor={(row) => row.code}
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
        ListFooterComponent={
          desk ? (
            <View className="mt-group">
              <Text variant="caption">
                Bank deposits and withdrawals, alert levels, deposits, printed
                statements and reconciliation are on the website.
              </Text>
              {url ? (
                <Button
                  variant="tinted"
                  className="mt-item min-h-[48px]"
                  onPress={() =>
                    void WebBrowser.openBrowserAsync(url, {
                      toolbarColor: brand.emerald,
                      controlsColor: brand.gold,
                    }).catch(() => undefined)
                  }
                >
                  Open the Treasury on the website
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
        renderItem={({ item }) => (
          <AccountRow
            account={item}
            onPress={
              desk?.canSeeMovements
                ? () =>
                    router.push({
                      pathname: "/treasury-account",
                      params: { account: item.code },
                    })
                : null
            }
          />
        )}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="mt-stack flex-row items-start gap-item">
      <Text variant="caption" className="flex-1">
        {label}
      </Text>
      <Text style={tabular}>{value}</Text>
    </View>
  );
}

function AccountRow({
  account,
  onPress,
}: {
  account: Account;
  onPress: (() => void) | null;
}) {
  const body = (
    <>
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">{account.name}</Text>
        <Text className="font-body-semibold" style={tabular}>
          {ugx(account.balance)}
        </Text>
      </View>
      {account.low ? (
        <Text className="text-destructive">
          Below its alert level of {ugx(account.alertLevel)}
        </Text>
      ) : null}
      {account.description ? (
        <Text variant="caption">{account.description}</Text>
      ) : null}
    </>
  );
  const label = `${account.name}, ${ugx(account.balance)}${account.low ? ", below its alert level" : ""}`;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, show movements`}
      onPress={onPress}
      className="min-h-[64px] justify-center rounded-card bg-card p-inset active:opacity-70"
    >
      {body}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityLabel={label}
      className="min-h-[64px] justify-center rounded-card bg-card p-inset"
    >
      {body}
    </View>
  );
}
