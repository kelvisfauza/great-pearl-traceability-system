import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


import { SavedNote } from "@/components/offline/SavedNote";
import { loadSaved } from "@/lib/offline/saved";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { getDispatchDesk, type GetDispatchDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Desk = GetDispatchDeskOutput;
type Show = "clearances" | "monitoring" | "reports";
type Row =
  | { kind: "clearance"; id: string; row: Desk["clearances"][number] }
  | { kind: "monitoring"; id: string; row: Desk["monitoring"][number] }
  | { kind: "report"; id: string; row: Desk["reports"][number] };
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: Desk };
const tabular = { fontVariant: ["tabular-nums" as const] };
const day = (value: string) => (value ? dayLabel(value) : "No date");

export default function DispatchScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [show, setShow] = useState<Show>("clearances");
  const [refreshing, setRefreshing] = useState(false);
  // Set when what is shown is the copy this phone saved, because nothing answered.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        const answer = await loadSaved("dispatch-desk", getDispatchDesk);
        setSavedAt(answer.savedAt);
        setState({ kind: "ready", desk: answer.data });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load the dispatch records",
              "Dispatch",
            ),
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
      // Returning from a confirmation, a new record, a report or a scan shows the new state.
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;
  const rows: Row[] = !desk
    ? []
    : show === "clearances"
      ? desk.clearances.map((row) => ({ kind: "clearance", id: row.id, row }))
      : show === "monitoring"
        ? desk.monitoring.map((row) => ({
            kind: "monitoring",
            id: row.id,
            row,
          }))
        : desk.reports.map((row) => ({ kind: "report", id: row.id, row }));
  const empty =
    show === "clearances"
      ? "No clearance forms yet. Store's clearance and delivery notes appear here."
      : show === "monitoring"
        ? "No dispatch monitoring forms yet. Forms issued for a dispatch appear here."
        : "No dispatch reports yet. Store and buyer weight comparisons appear here.";

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={savedAt} /> : null}
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading dispatch records"
          className="gap-stack"
        >
          {[0, 1, 2, 3].map((i) => (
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
      {desk ? (
        <View className="mb-item gap-item">
          <View>
            <Text variant="caption">Clearances waiting for Procurement</Text>
            <Text
              accessibilityLabel={`${desk.waiting} clearances waiting for Procurement`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {desk.waiting}
            </Text>
          </View>
          {desk.canRecord ? (
            <Button
              className="min-h-[48px]"
              onPress={() => router.push("/dispatch-new")}
            >
              Record a dispatch
            </Button>
          ) : null}
          <Choice
            label="Which records"
            value={show}
            onChange={setShow}
            options={[
              { value: "clearances", label: "Clearances" },
              { value: "monitoring", label: "Monitoring" },
              { value: "reports", label: "Reports" },
            ]}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Dispatch",
          headerBackTitle: "Back",
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(row) => `${row.kind}-${row.id}`}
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
          desk ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">{empty}</Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          desk ? (
            <Text variant="caption" className="mt-group">
              The newest 60 of each are listed. Creating and printing clearance
              forms, and attaching a sale, are on the website.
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
        renderItem={({ item }) =>
          item.kind === "clearance" ? (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">
                  {item.row.buyer}
                </Text>
                <Text className="font-body-semibold" style={tabular}>
                  {kg(item.row.kilograms)}
                </Text>
              </View>
              <Text variant="caption">
                {[
                  item.row.formNumber,
                  item.row.deliveryNote,
                  day(item.row.date),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              <Text variant="caption">
                {[
                  item.row.coffeeType,
                  `${item.row.bags} bags`,
                  item.row.vehicle,
                  item.row.driver,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              <Text
                className={
                  item.row.waiting ? "mt-stack text-destructive" : "mt-stack"
                }
              >
                {item.row.state}
                {item.row.saleAttached ? ", sale attached" : ""}
              </Text>
              {desk?.canConfirm && item.row.waiting ? (
                <Button
                  accessibilityLabel={`Confirm ${item.row.formNumber}`}
                  className="mt-item min-h-[48px]"
                  onPress={() =>
                    router.push({
                      pathname: "/dispatch-confirm",
                      params: { id: item.row.id },
                    })
                  }
                >
                  Confirm sale basis
                </Button>
              ) : null}
              <Button
                variant="tinted"
                accessibilityLabel={`Documents for ${item.row.formNumber}`}
                className="mt-item min-h-[48px]"
                onPress={() =>
                  router.push({
                    pathname: "/documents",
                    params: { target: "clearance", id: item.row.id },
                  })
                }
              >
                {item.row.scans > 0
                  ? `Documents (${item.row.scans})`
                  : "Scan the signed form"}
              </Button>
            </View>
          ) : item.kind === "monitoring" ? (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">
                  {item.row.buyer ?? "No buyer entered"}
                </Text>
                <Text className="font-body-semibold" style={tabular}>
                  {item.row.storeKilograms === null
                    ? "No weight"
                    : kg(item.row.storeKilograms)}
                </Text>
              </View>
              <Text variant="caption">
                {[
                  item.row.formNumber,
                  day(item.row.date),
                  item.row.coffeeType,
                  item.row.vehicles,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              <Text variant="caption" style={tabular}>
                {item.row.buyerKilograms === null
                  ? "Buyer's weight not entered yet"
                  : `Buyer weighed ${kg(item.row.buyerKilograms)}${item.row.difference === null ? "" : `, difference ${kg(item.row.difference)}`}`}
              </Text>
              <Text className="mt-stack">
                {item.row.state},{" "}
                {item.row.scanAttached
                  ? "signed scan attached"
                  : "no signed scan yet"}
              </Text>
              <Button
                variant="tinted"
                accessibilityLabel={`Documents for ${item.row.formNumber}`}
                className="mt-item min-h-[48px]"
                onPress={() =>
                  router.push({
                    pathname: "/documents",
                    params: { target: "monitoring", id: item.row.id },
                  })
                }
              >
                {item.row.scanAttached
                  ? "Open the signed form"
                  : "Scan the signed form"}
              </Button>
              {desk?.canRecord && !item.row.filed ? (
                <Button
                  accessibilityLabel={`File the report for ${item.row.formNumber}`}
                  className="mt-stack min-h-[48px]"
                  onPress={() =>
                    router.push({
                      pathname: "/dispatch-report",
                      params: { id: item.row.id },
                    })
                  }
                >
                  File the dispatch report
                </Button>
              ) : null}
            </View>
          ) : (
            <View className="rounded-card bg-card p-inset">
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">
                  {item.row.buyer}
                </Text>
                <Text className="font-body-semibold" style={tabular}>
                  {kg(item.row.storeKilograms)}
                </Text>
              </View>
              <Text variant="caption">
                {[
                  day(item.row.date),
                  item.row.coffeeType,
                  `${item.row.trucks} ${item.row.trucks === 1 ? "truck" : "trucks"}`,
                  item.row.preparedBy,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              <Text variant="caption" style={tabular}>
                {item.row.buyerKilograms === null
                  ? "Buyer's weight not entered"
                  : `Buyer weighed ${kg(item.row.buyerKilograms)}, difference ${kg(item.row.storeKilograms - item.row.buyerKilograms)}`}
                {item.row.deductedKilograms > 0
                  ? `, ${kg(item.row.deductedKilograms)} deducted`
                  : ""}
              </Text>
              <Text className="mt-stack">{item.row.state}</Text>
              <Button
                variant="tinted"
                accessibilityLabel={`Documents for the ${item.row.buyer} report`}
                className="mt-item min-h-[48px]"
                onPress={() =>
                  router.push({
                    pathname: "/documents",
                    params: { target: "report", id: item.row.id },
                  })
                }
              >
                {item.row.scanAttached
                  ? "Open the document"
                  : "Attach a document"}
              </Button>
            </View>
          )
        }
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
