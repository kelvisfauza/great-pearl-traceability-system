import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getVendorAccount, type GetVendorAccountOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { pickRecord } from "@/lib/picked-record";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Account = GetVendorAccountOutput;
type Record = Account["records"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: Account };
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function VendorScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { vendor } = useLocalSearchParams<{ vendor?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!vendor)
        return setState({
          kind: "error",
          message:
            "This vendor account could not be opened. Go back and choose it again.",
        });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await getVendorAccount({ vendor }) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load this vendor account",
              "vendor accounts",
            ),
          });
      }
    },
    [vendor, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const data = state.kind === "ready" ? state.data : null;

  const open = (record: Record) => {
    pickRecord({
      kind: record.request ? "Vendor request" : "Vendor payment",
      title: record.description,
      owner: data?.vendor.name ?? "Vendor",
      amount: record.request ? record.requested : record.paid,
      moneyIn: null,
      at: record.at,
      details: [
        { label: "Reference", value: record.reference },
        ...record.details,
      ],
    });
    router.push("/record-detail");
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: data?.vendor.name ?? "Vendor account",
          headerBackTitle: "Vendors",
        }}
      />
      <FlatList
        data={data?.records ?? []}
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
          <View>
            {state.kind === "loading" ? (
              <View
                accessibilityLabel="Loading the vendor account"
                className="gap-stack"
              >
                <View className="min-h-[150px] rounded-card bg-muted" />
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    className="min-h-[84px] rounded-card bg-muted"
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
                  <Text className="text-sm text-brand-gold">Still to pay</Text>
                  <Text
                    accessibilityLabel={`Still to pay ${ugx(data.outstanding)}`}
                    className="mt-inline font-display text-brand-cream"
                    style={{ fontSize: 34, lineHeight: 42, ...tabular }}
                  >
                    {ugx(data.outstanding)}
                  </Text>
                  <Text
                    className="mt-stack text-sm text-brand-cream/80"
                    style={{ maxWidth: 240 }}
                  >
                    {[
                      data.vendor.number,
                      data.vendor.category,
                      data.vendor.phone ?? "No phone saved",
                    ].join(", ")}
                  </Text>
                </BrandBanner>
                <View className="mt-item rounded-card bg-card p-inset">
                  <Line label="Requested" value={ugx(data.requested)} />
                  <Line
                    label="Approved, with charges"
                    value={ugx(data.approved)}
                  />
                  <Line
                    label="Recorded paid, with charges"
                    value={ugx(data.paid)}
                  />
                </View>
                {data.vendor.notes ? (
                  <Text variant="caption" className="mt-item">
                    {data.vendor.notes}
                  </Text>
                ) : null}
                <Text className="mb-stack mt-group font-body-semibold">
                  Requests and payments
                </Text>
              </View>
            ) : null}
          </View>
        }
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          data ? (
            <View className="rounded-card bg-card p-inset">
              <Text>
                No requests or payments are attached to this vendor yet. They
                appear here once a request names this vendor.
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          data && data.records.length > 0 ? (
            <Text variant="caption" className="mt-item">
              Request dates are not payment dates. Printing the statement and
              adding vendors are on the website.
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.description}, ${item.state}, show details`}
            onPress={() => open(item)}
            className="min-h-[64px] rounded-card bg-card p-inset active:opacity-70"
          >
            <View className="flex-row items-start gap-item">
              <Text className="flex-1" numberOfLines={2}>
                {item.description}
              </Text>
              <Text className="font-body-semibold" style={tabular}>
                {ugx(item.request ? item.requested : item.paid)}
              </Text>
            </View>
            <Text variant="caption">
              {item.kind}, {item.state}
              {item.request && item.outstanding > 0
                ? `, ${ugx(item.outstanding)} still to pay`
                : ""}
            </Text>
            <Text variant="caption" style={tabular}>
              {item.at ? ugandaDateTime(item.at) : "No date saved"}, ref{" "}
              {item.reference}
            </Text>
          </Pressable>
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
    <View className="flex-row items-start gap-item py-inline">
      <Text variant="caption" className="flex-1">
        {label}
      </Text>
      <Text style={tabular}>{value}</Text>
    </View>
  );
}
