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
  Linking,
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
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  getProcurementDesk,
  listProcurementSuppliers,
  type GetProcurementDeskOutput,
  type ListProcurementSuppliersOutput,
} from "@/lib/api.gen";
import { dayLabel, kg, shortDay, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { reminderWasSent } from "@/lib/reminders-sent";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Desk = GetProcurementDeskOutput;
type FollowUp = Desk["followUps"]["groups"][number]["items"][number];
type Supplier = ListProcurementSuppliersOutput["suppliers"][number];
type Tab = "followUps" | "suppliers";
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: Desk };
type Found =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; list: ListProcurementSuppliersOutput };
type Row =
  | { kind: "group"; key: string; name: string; count: number }
  | {
      kind: "followUp";
      key: string;
      item: FollowUp;
      first: boolean;
      last: boolean;
    }
  | { kind: "more"; key: string; hidden: number }
  | {
      kind: "supplier";
      key: string;
      supplier: Supplier;
      first: boolean;
      last: boolean;
    };

const typeName = (type: string) =>
  type ? type.charAt(0).toUpperCase() + type.slice(1) : "Coffee";

export default function ProcurementScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [found, setFound] = useState<Found>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("followUps");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getProcurementDesk() });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401)
          return void recheckSession();
        if (quiet) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Procurement."
              : error instanceof BackendUnavailableError
                ? "Procurement is not available here."
                : "We could not load Procurement. Check your connection and try again.",
        });
      }
    },
    [recheckSession],
  );

  const loadSuppliers = useCallback(
    async (text: string, quiet: boolean) => {
      const mine = ++request.current;
      if (!quiet) setFound({ kind: "loading" });
      try {
        const list = await listProcurementSuppliers(
          text.trim() ? { search: text.trim() } : {},
        );
        // A slower answer to an earlier search never replaces a newer one.
        if (mine === request.current) setFound({ kind: "ready", list });
      } catch (error) {
        if (mine !== request.current) return;
        if (error instanceof ApiError && error.status === 401)
          return void recheckSession();
        if (!quiet) setFound({ kind: "error" });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  // Suppliers are read when their list is first opened; typing waits a moment before each search.
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || tab !== "suppliers") return;
    if (!opened.current) {
      opened.current = true;
      void loadSuppliers(search, false);
      return;
    }
    const timer = setTimeout(() => void loadSuppliers(search, true), 350);
    return () => clearTimeout(timer);
  }, [loadSuppliers, ready, search, tab]);

  // Read again on returning to the screen, so the day's new deliveries are counted.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      if (visited.current) void load(true);
      visited.current = true;
    }, [load, ready]),
  );

  const call = useCallback(
    (name: string, phone: string) => {
      void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`).catch(() =>
        toast.show({
          message: `This device could not start a call to ${name}. Their number is ${phone}.`,
        }),
      );
    },
    [toast],
  );

  if (!ready) return <Redirect href="/" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const words = search.trim();
  const rows: Row[] = [];
  if (desk && tab === "followUps") {
    for (const group of desk.followUps.groups) {
      rows.push({
        kind: "group",
        key: `g-${group.name}`,
        name: group.name,
        count: group.count,
      });
      group.items.forEach((item, index) =>
        rows.push({
          kind: "followUp",
          key: item.id,
          item,
          first: index === 0,
          last:
            index === group.items.length - 1 &&
            group.count === group.items.length,
        }),
      );
      if (group.count > group.items.length)
        rows.push({
          kind: "more",
          key: `m-${group.name}`,
          hidden: group.count - group.items.length,
        });
    }
  }
  if (desk && tab === "suppliers" && found.kind === "ready") {
    found.list.suppliers.forEach((supplier, index) =>
      rows.push({
        kind: "supplier",
        key: supplier.id,
        supplier,
        first: index === 0,
        last: index === found.list.suppliers.length - 1,
      }),
    );
  }

  const canText = desk?.canSendReminders === true;
  const week = desk?.week;
  const header = (
    <View>
      {week ? (
        <View className="mb-group">
          <Text variant="caption">Bought this week</Text>
          <Text
            accessibilityLabel={`Bought this week ${kg(week.kilograms)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 36, lineHeight: 44 }}
          >
            {kg(week.kilograms)}
          </Text>
          <Text variant="caption" className="mt-inline">
            {shortDay(week.start)} to {shortDay(week.lastDay)}:{" "}
            {week.deliveries}{" "}
            {week.deliveries === 1 ? "delivery" : "deliveries"}, {week.bags}{" "}
            bags
          </Text>
          {week.types.map((type) => (
            <Text key={type.coffeeType} variant="caption">
              {typeName(type.coffeeType)} {kg(type.kilograms)}
              {type.averagePrice == null
                ? ", no saved buying price yet"
                : `, average ${ugx(type.averagePrice)} per kg`}
              {type.changePercent == null
                ? ""
                : ` (${type.changePercent > 0 ? "+" : ""}${type.changePercent.toFixed(1)}% on last week)`}
            </Text>
          ))}
        </View>
      ) : null}
      {desk ? (
        <View className="mb-group rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Reference prices</Text>
          {desk.referencePrices.length === 0 ? (
            <Text variant="caption" className="mt-inline">
              No reference prices are saved.
            </Text>
          ) : (
            desk.referencePrices.map((price) => (
              <View
                key={price.grade}
                className="mt-stack flex-row items-center justify-between gap-item"
              >
                <Text className="flex-1">{price.grade}</Text>
                <Text
                  className="font-body-medium"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {ugx(price.pricePerKg)} per kg
                </Text>
              </View>
            ))
          )}
          {desk.referencePricesUpdatedAt && desk.referencePrices.length > 0 ? (
            <Text variant="caption" className="mt-stack">
              Last updated{" "}
              {dayLabel(desk.referencePricesUpdatedAt.slice(0, 10))}
            </Text>
          ) : null}
        </View>
      ) : null}
      {desk ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clearance confirmations"
          onPress={() => router.push("/dispatch")}
          className="mb-item min-h-[52px] justify-center rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <Text className="font-body-medium">Clearance confirmations</Text>
          <Text variant="caption">
            Confirm Store clearances against a contract or as a spot sale
          </Text>
        </Pressable>
      ) : null}
      {desk ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Daily report, ${desk.reportFiledToday ? "filed today" : "not filed today"}`}
          onPress={() => router.push("/procurement-report")}
          className="mb-item min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="font-body-medium">Daily report</Text>
            <Text
              variant="caption"
              className={desk.reportFiledToday ? undefined : "text-destructive"}
            >
              {desk.reportFiledToday
                ? "Filed today. Tap to change it."
                : "Not filed today. Due every working day."}
            </Text>
          </View>
          <SymbolView
            {...symbolProps("chevron.right")}
            size={16}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
      ) : null}
      {desk ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vendor accounts"
          onPress={() => router.push("/vendors")}
          className="mb-group min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="font-body-medium">Vendor accounts</Text>
            <Text variant="caption">
              Service providers, with their requests and payments.
            </Text>
          </View>
          <SymbolView
            {...symbolProps("chevron.right")}
            size={16}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
      ) : null}
      {desk ? (
        <View className="mb-item">
          <Choice
            label="What to show"
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "followUps",
                label: `Follow up (${desk.followUps.total})`,
              },
              { value: "suppliers", label: `Suppliers (${desk.suppliers})` },
            ]}
          />
        </View>
      ) : null}
      {desk && tab === "followUps" && desk.followUps.total > 0 ? (
        <Text variant="caption" className="mb-item">
          {desk.followUps.urgent} urgent, {desk.followUps.followUp} to follow
          up, {desk.followUps.info} for information
        </Text>
      ) : null}
      {desk && tab === "suppliers" ? (
        <Input
          accessibilityLabel="Search suppliers"
          placeholder="Search supplier name or code"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="mb-item"
        />
      ) : null}
      {state.kind === "loading" ||
      (desk && tab === "suppliers" && found.kind === "loading") ? (
        <View accessibilityLabel="Loading Procurement" className="gap-stack">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} className="min-h-[76px] rounded-card bg-muted" />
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
      {desk && tab === "suppliers" && found.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>
            We could not load the suppliers. Check your connection and try
            again.
          </Text>
          <Button
            className="mt-item"
            onPress={() => void loadSuppliers(search, false)}
          >
            Try again
          </Button>
        </View>
      ) : null}
    </View>
  );

  const settled = desk && (tab === "followUps" || found.kind === "ready");
  const empty =
    tab === "followUps"
      ? {
          title: "Nothing to follow up",
          detail:
            "Overdue bookings, quiet suppliers and contracts at risk appear here.",
        }
      : words
        ? {
            title: "No supplier matches that search",
            detail: "Try another part of the name, or the supplier's code.",
          }
        : {
            title: "No suppliers registered yet",
            detail: "Suppliers appear here once they are registered.",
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
            title: "Procurement",
            headerBackTitle: "Back",
          }}
        />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void Promise.all([
                  load(true),
                  opened.current ? loadSuppliers(search, true) : undefined,
                ]).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={
            settled ? (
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
                  {tab === "suppliers"
                    ? "The first 50 suppliers by name are listed. Search to find another. Tap a supplier to call them. "
                    : canText
                      ? "Call a supplier or send them a reminder text from a follow-up. "
                      : "Call a supplier from a follow-up. Reminder texts are sent by administrators, HR and Finance. "}
                  Meal plans, clearance confirmations, contracts and the other
                  reports are on the website.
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
                    Open Procurement on the website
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
          renderItem={({ item: row }) => {
            if (row.kind === "group")
              return (
                <Text
                  accessibilityRole="header"
                  className="mb-stack mt-item font-body-semibold"
                >
                  {row.name} ({row.count})
                </Text>
              );
            if (row.kind === "more")
              return (
                <View className="rounded-b-card border-t-hairline border-border bg-card px-inset py-item">
                  <Text variant="caption">
                    {row.hidden} more in this group. The website lists them all.
                  </Text>
                </View>
              );
            if (row.kind === "followUp") {
              const { item } = row;
              const { phone, supplierId, reminder } = item;
              const texted = reminderWasSent(item.id);
              return (
                <View
                  className={`bg-card px-inset py-item ${row.first ? "rounded-t-card" : "border-t-hairline border-border"} ${row.last ? "rounded-b-card" : ""}`}
                >
                  <Text numberOfLines={2} className="font-body-medium">
                    {item.title}
                  </Text>
                  <Text variant="caption" className="mt-inline">
                    {item.detail}
                  </Text>
                  <Text
                    variant="caption"
                    className={item.urgent ? "text-destructive" : undefined}
                  >
                    {item.label}
                    {phone ? `, ${phone}` : ""}
                  </Text>
                  {phone ? (
                    <View className="mt-stack flex-row gap-stack">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Call ${item.title}`}
                        onPress={() => call(item.title, phone)}
                        className="min-h-[44px] flex-1 flex-row items-center justify-center gap-inline rounded-control bg-input px-4 active:bg-secondary"
                      >
                        <SymbolView
                          {...symbolProps("phone.fill")}
                          size={16}
                          tintColor={colors.primary}
                        />
                        <Text className="font-body-medium">Call</Text>
                      </Pressable>
                      {canText && supplierId && reminder ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${texted ? "Reminder sent to" : "Send reminder to"} ${item.title}`}
                          onPress={() =>
                            router.push({
                              pathname: "/procurement-reminder",
                              params: {
                                followUpId: item.id,
                                supplierId,
                                name: item.title,
                                phone,
                                message: reminder,
                              },
                            })
                          }
                          className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-input px-4 active:bg-secondary"
                        >
                          <Text className="font-body-medium">
                            {texted ? "Reminder sent" : "Send reminder"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            }
            const { supplier } = row;
            const shape = `min-h-[64px] flex-row items-center gap-item bg-card px-inset py-item ${row.first ? "rounded-t-card" : "border-t-hairline border-border"} ${row.last ? "rounded-b-card" : ""}`;
            const body = (
              <>
                <View className="flex-1">
                  <Text numberOfLines={1} className="font-body-medium">
                    {supplier.name}
                  </Text>
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    className="mt-inline"
                  >
                    {[supplier.code, supplier.origin]
                      .filter(Boolean)
                      .join(", ") || "No code or origin on file"}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {supplier.phone ?? "No phone number on file"}
                  </Text>
                </View>
                {supplier.phone ? (
                  <SymbolView
                    {...symbolProps("phone.fill")}
                    size={18}
                    tintColor={colors.primary}
                  />
                ) : null}
              </>
            );
            return supplier.phone ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Call ${supplier.name} on ${supplier.phone}`}
                onPress={() => call(supplier.name, supplier.phone ?? "")}
                className={`${shape} active:bg-secondary`}
              >
                {body}
              </Pressable>
            ) : (
              <View className={shape}>{body}</View>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
