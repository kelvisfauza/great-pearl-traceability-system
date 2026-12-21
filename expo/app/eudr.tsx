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
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, getEudrDesk, type GetEudrDeskOutput } from "@/lib/api.gen";
import { kg, shortDay, dayLabel } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Document = GetEudrDeskOutput["documents"][number];
type Sale = NonNullable<GetEudrDeskOutput["sales"]>[number];
type Row =
  | { kind: "document"; id: string; document: Document }
  | { kind: "sale"; id: string; sale: Sale };
type Tab = "documents" | "sales";
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetEudrDeskOutput };

export default function EudrScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("documents");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setState({ kind: "loading" });
      try {
        const desk = await getEudrDesk(
          text.trim() ? { search: text.trim() } : {},
        );
        // A slower answer to an earlier search never replaces a newer one.
        if (mine !== request.current) return;
        setState({ kind: "ready", desk });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401)
          return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to EUDR Documentation."
              : error instanceof BackendUnavailableError
                ? "EUDR Documentation is not available here."
                : "We could not load EUDR Documentation. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  // The first read is immediate; typing waits a moment so each letter does not start a search.
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      void load(search, false);
      return;
    }
    const timer = setTimeout(() => void load(search, true), 350);
    return () => clearTimeout(timer);
  }, [load, ready, search]);

  // Read again on returning to the screen, so coffee documented or sold meanwhile is reflected.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (visited.current) void load(search, true);
      visited.current = true;
      // Only returning to the screen reads again; typing is handled above.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const summary = desk?.summary;
  const showing: Tab = tab === "sales" && desk?.sales ? "sales" : "documents";
  const rows: Row[] = !desk
    ? []
    : showing === "sales"
      ? (desk.sales ?? []).map((sale) => ({ kind: "sale", id: sale.id, sale }))
      : desk.documents.map((document) => ({
          kind: "document",
          id: document.id,
          document,
        }));
  const words = search.trim();
  const empty = words
    ? {
        title: "Nothing matches that search",
        detail: "Try the batch number, the coffee type or the buyer's name.",
      }
    : showing === "documents"
      ? {
          title: "No coffee has been documented yet",
          detail:
            "Documented coffee appears here once it is entered on the website.",
        }
      : {
          title: "No EUDR sale has been recorded yet",
          detail: "Sales of documented coffee appear here.",
        };

  const header = (
    <View>
      {summary ? (
        <View className="mb-group">
          <Text variant="caption">Documented coffee still available</Text>
          <Text
            accessibilityLabel={`Documented coffee still available ${kg(summary.availableKg)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {kg(summary.availableKg)}
          </Text>
          <Text variant="caption" className="mt-inline">
            Documented {kg(summary.documentedKg)} in{" "}
            {summary.documents.toLocaleString("en-US")} documents
          </Text>
          <Text variant="caption">
            {summary.soldKg === null
              ? ""
              : `Recorded sales ${kg(summary.soldKg)}. `}
            {summary.batchesWithCoffee.toLocaleString("en-US")} traceable
            batches still hold coffee
          </Text>
        </View>
      ) : null}
      {desk?.sales ? (
        <View className="mb-item">
          <Choice
            label="Documents or sales"
            value={showing}
            onChange={setTab}
            options={[
              { value: "documents", label: "Documents" },
              { value: "sales", label: "Sales" },
            ]}
          />
        </View>
      ) : null}
      <Input
        accessibilityLabel="Search EUDR Documentation"
        placeholder={
          desk?.sales
            ? "Search batch, coffee type or buyer"
            : "Search batch or coffee type"
        }
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="mb-item"
      />
      {state.kind === "ready" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dispatch and clearance"
          onPress={() => router.push("/dispatch")}
          className="mb-item min-h-[52px] justify-center rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <Text className="font-body-medium">Dispatch and clearance</Text>
          <Text variant="caption">
            Record a dispatch, file its report and scan signed forms
          </Text>
        </Pressable>
      ) : null}
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading EUDR Documentation"
          className="gap-stack"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[76px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(search, false)}>
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: "EUDR Documentation",
            headerBackTitle: "Back",
          }}
        />
        <FlatList
          data={rows}
          keyExtractor={(row) => `${row.kind}-${row.id}`}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(search, true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{empty.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {empty.detail}
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            desk ? (
              <View className="mt-group">
                <Text variant="caption">
                  The 50 newest {showing === "sales" ? "sales" : "documents"}{" "}
                  are listed. Search to find an older one.
                  {showing === "documents"
                    ? " Tap a document to see its batches and receipts."
                    : ""}{" "}
                  Documenting coffee, recording sales, sale prices, receipts and
                  dispatch reports are on the website.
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
                    Open EUDR on the website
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
          renderItem={({ item, index }) => {
            const edges = `${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === rows.length - 1 ? "rounded-b-card" : ""}`;
            if (item.kind === "sale") {
              const sale = item.sale;
              return (
                <View
                  accessible
                  accessibilityLabel={`${sale.buyer}, ${kg(sale.kilograms)}, ${dayLabel(sale.date)}`}
                  className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${edges}`}
                >
                  <View className="flex-1">
                    <Text numberOfLines={1} className="font-body-medium">
                      {sale.buyer}
                    </Text>
                    <Text
                      variant="caption"
                      numberOfLines={1}
                      className="mt-inline"
                    >
                      {sale.coffeeType}, {dayLabel(sale.date)}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      From {sale.batch}
                    </Text>
                  </View>
                  <Text className="font-body-semibold">
                    {kg(sale.kilograms)}
                  </Text>
                </View>
              );
            }
            const document = item.document;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Document ${document.batchNumber}, ${document.coffeeType}, ${kg(document.availableKg)} left`}
                onPress={() =>
                  router.push({
                    pathname: "/eudr-document",
                    params: { id: document.id },
                  })
                }
                className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item active:bg-secondary ${edges}`}
              >
                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    className="font-body-medium"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {document.batchNumber}
                  </Text>
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    className="mt-inline"
                  >
                    {document.coffeeType}, {shortDay(document.date)},{" "}
                    {document.status}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    Documented {kg(document.totalKg)}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-body-semibold">
                    {kg(document.availableKg)}
                  </Text>
                  <Text variant="caption">left</Text>
                </View>
                <SymbolView
                  {...symbolProps("chevron.right")}
                  size={16}
                  tintColor={colors.mutedForeground}
                />
              </Pressable>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
