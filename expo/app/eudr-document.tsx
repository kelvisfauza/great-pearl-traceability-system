import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Text } from "@/components/ui/Text";
import { ApiError, getEudrDocument, type GetEudrDocumentOutput } from "@/lib/api.gen";
import { dayLabel, kg } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Detail = GetEudrDocumentOutput;
type Line = { id: string; title: string; first: string; second: string; amount: string; note: string };
type Tab = "batches" | "sales";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; detail: Detail };

export default function EudrDocumentScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const [tab, setTab] = useState<Tab>("batches");
  const ready = phase.kind === "ready";

  const signedOut = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        void recheckSession();
        return true;
      }
      return false;
    },
    [recheckSession],
  );

  useEffect(() => {
    if (!ready || !id) return;
    let current = true;
    setState({ kind: "loading" });
    getEudrDocument({ documentId: id })
      .then((detail) => {
        if (current) setState({ kind: "ready", detail });
      })
      .catch((error: unknown) => {
        if (!current || signedOut(error)) return;
        setState({
          kind: "error",
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to EUDR Documentation."
              : error instanceof ApiError && error.status === 404
                ? "That document was not found."
                : error instanceof BackendUnavailableError
                  ? "EUDR Documentation is not available here."
                  : "We could not open this document. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [id, ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;
  if (!id) return <Redirect href="/eudr" />;

  const detail = state.kind === "ready" ? state.detail : null;
  const document = detail?.document;
  const showing: Tab = tab === "sales" && detail?.sales ? "sales" : "batches";
  const lines: Line[] = !detail
    ? []
    : showing === "batches"
      ? detail.batches.map((batch) => ({
          id: batch.id,
          title: batch.name,
          first: `${batch.status}, ${kg(batch.kilograms)} documented`,
          second: batch.receipts.length ? `Receipts: ${batch.receipts.join(", ")}` : "No receipts recorded",
          amount: kg(batch.availableKg),
          note: "left",
        }))
      : (detail.sales ?? []).map((sale) => ({
          id: sale.id,
          title: sale.buyer,
          first: dayLabel(sale.date),
          second: `From ${sale.batch}`,
          amount: kg(sale.kilograms),
          note: "sold",
        }));

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading document" className="gap-stack">
          <View className="min-h-[140px] rounded-card bg-muted" />
          <View className="min-h-[48px] rounded-card bg-muted" />
          <View className="min-h-[200px] rounded-card bg-muted" />
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => setRound((n) => n + 1)}>
            Try again
          </Button>
        </View>
      ) : null}
      {document && detail ? (
        <>
          <View className="mb-group">
            <Text variant="caption">
              {document.coffeeType}, {dayLabel(document.date)}, {document.status}
            </Text>
            <Text
              accessibilityLabel={`${kg(document.availableKg)} left`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {kg(document.availableKg)} left
            </Text>
            <Text variant="caption" className="mt-inline">
              Documented {kg(document.totalKg)}, bulked {kg(document.bulkedKg)}
            </Text>
            <Text variant="caption">{document.receipts.toLocaleString("en-US")} receipts on the document</Text>
            {detail.notes ? (
              <Text variant="caption" className="mt-stack">
                Note: {detail.notes}
              </Text>
            ) : null}
          </View>
          {detail.sales ? (
            <View className="mb-item">
              <Choice
                label="Batches or sales"
                value={showing}
                onChange={setTab}
                options={[
                  { value: "batches", label: `Batches (${detail.batches.length})` },
                  { value: "sales", label: `Sales (${detail.sales.length})` },
                ]}
              />
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: document?.batchNumber ?? "Document", headerBackTitle: "EUDR" }} />
      <FlatList
        data={lines}
        keyExtractor={(line) => line.id}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={header}
        ListEmptyComponent={
          detail ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                {showing === "batches" ? "This document has no traceable batches" : "Nothing has been sold from this document"}
              </Text>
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
        renderItem={({ item, index }) => (
          <View
            accessible
            accessibilityLabel={`${item.title}, ${item.amount} ${item.note}, ${item.first}, ${item.second}`}
            className={`min-h-[76px] flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === lines.length - 1 ? "rounded-b-card" : ""}`}
          >
            <View className="flex-1">
              <Text numberOfLines={1} className="font-body-medium">
                {item.title}
              </Text>
              <Text variant="caption" numberOfLines={1} className="mt-inline">
                {item.first}
              </Text>
              <Text variant="caption" numberOfLines={2}>
                {item.second}
              </Text>
            </View>
            <View className="items-end">
              <Text className="font-body-semibold">{item.amount}</Text>
              <Text variant="caption">{item.note}</Text>
            </View>
          </View>
        )}
      />
    </View>
  );
}
