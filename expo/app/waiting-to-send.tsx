import { Redirect, Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { discard, sendWaiting, useOutbox } from "@/lib/offline/outbox";
import { STATE_WORDS, type OutboxItem } from "@/lib/offline/rules";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

const KIND: Record<OutboxItem["kind"], string> = { delivery: "Delivery", sale: "Sale", assessment: "Quality readings" };

// The entries made with no connection: what waits to be sent, and what needs the person before it can be saved.
export default function WaitingToSendScreen() {
  const { phase, retry } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const items = useOutbox();
  const [busy, setBusy] = useState(false);
  if (phase.kind !== "ready") return <Redirect href="/" />;

  const waiting = items.filter((item) => item.state === "waiting").length;

  const sendNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await sendWaiting();
      if (result.signedOut) return void retry();
      toast.show({
        message:
          result.sent + result.refused === 0
            ? "Still no connection. They stay here and are sent when it returns."
            : `${result.sent} sent${result.refused > 0 ? `, ${result.refused} not accepted` : ""}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const open = (item: OutboxItem) => {
    if (item.kind === "assessment") router.push({ pathname: "/quality-assess", params: { id: item.entry.deliveryId } });
    else if (item.kind === "delivery") router.push({ pathname: "/store-new", params: { draft: item.id } });
    else router.push({ pathname: "/sales-record", params: { draft: item.id } });
  };

  const remove = (item: OutboxItem) =>
    Alert.alert("Delete this entry?", `${item.title} was never sent. Deleting it cannot be undone.`, [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => discard(item.id) },
    ]);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Kept on this phone", headerBackTitle: "Back" }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        ListHeaderComponent={
          items.length > 0 ? (
            <View className="mb-group">
              <Text variant="caption">
                These were entered with no connection. They are sent by themselves when the connection returns, and each is saved once.
              </Text>
              {waiting > 0 ? (
                <Button className="mt-item min-h-[48px]" disabled={busy} onPress={() => void sendNow()}>
                  {busy ? "Sending…" : "Send now"}
                </Button>
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">Nothing is waiting</Text>
            <Text variant="caption" className="mt-inline">
              Deliveries, sales and quality readings entered with no connection appear here until they are sent.
            </Text>
            <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
              Go back
            </Button>
          </View>
        }
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={({ item }) => (
          <View className="rounded-card bg-card p-inset">
            <Text variant="caption">
              {KIND[item.kind]}, entered {ugandaTime(item.createdAt)}
            </Text>
            <Text className="mt-inline font-body-semibold">{item.title}</Text>
            <Text variant="caption" className="mt-inline">
              {item.detail}
            </Text>
            <Text className={`mt-stack ${item.state === "attention" ? "text-destructive" : ""}`}>{item.message ?? STATE_WORDS[item.state]}</Text>
            <View className="mt-item flex-row gap-item">
              {item.state !== "waiting" ? (
                <Button className="min-h-[48px] flex-1" onPress={() => open(item)}>
                  Open
                </Button>
              ) : null}
              <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => remove(item)}>
                Delete
              </Button>
            </View>
          </View>
        )}
      />
    </View>
  );
}
