import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listKeptOnPhones, type ListKeptOnPhonesOutput } from "@/lib/api.gen";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { discard, sendWaiting, useOutbox, useSent } from "@/lib/offline/outbox";
import { KIND_WORDS, SEND_EVERY_SECONDS, STATE_WORDS, type OutboxItem, type SentItem } from "@/lib/offline/rules";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Phone = ListKeptOnPhonesOutput["phones"][number];
type Row =
  | { key: string; kind: "kept"; item: OutboxItem }
  | { key: string; kind: "heading"; title: string; note: string }
  | { key: string; kind: "sent"; item: SentItem }
  | { key: string; kind: "phone"; phone: Phone };

const DRAFT_SCREEN = {
  delivery: "/store-new",
  sale: "/sales-record",
  hulling: "/milling-record",
  millingCustomer: "/milling-customer-new",
  samplingOrder: "/sampling-order-new",
  dispatch: "/dispatch-new",
  leave: "/leave",
} as const;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The entries made with no connection: what still waits on this phone, what was sent from it, and, for
// administrators, which other phones still hold entries.
export default function WaitingToSendScreen() {
  const { phase, retry } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const items = useOutbox();
  const sent = useSent();
  const [busy, setBusy] = useState(false);
  // Only administrators get an answer; everyone else is refused and sees no such section.
  const [phones, setPhones] = useState<Phone[] | null>(null);
  const ready = phase.kind === "ready";

  const loadPhones = useCallback(() => {
    listKeptOnPhones()
      .then((answer) => setPhones(answer.phones))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (ready) loadPhones();
  }, [loadPhones, ready]);

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = items.map((item) => ({ key: `kept:${item.id}`, kind: "kept" as const, item }));
    if (sent.length > 0) {
      list.push({
        key: "heading:sent",
        kind: "heading",
        title: "Sent from this phone",
        note: "Entries made with no connection that the system now has. The newest 100 are listed.",
      });
      for (const item of sent) list.push({ key: `sent:${item.id}`, kind: "sent", item });
    }
    if (phones) {
      list.push({
        key: "heading:phones",
        kind: "heading",
        title: "Other phones",
        note:
          phones.length > 0
            ? "Staff whose phones still held entries when they last reached the system. Entries made since a phone lost its connection are not known until it is back."
            : "No phone has said it still holds entries. A phone with no connection cannot say so until it is back.",
      });
      for (const phone of phones) list.push({ key: `phone:${phone.id}`, kind: "phone", phone });
    }
    return list;
  }, [items, phones, sent]);

  if (!ready) return <Redirect href="/" />;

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
      loadPhones();
    } finally {
      setBusy(false);
    }
  };

  const open = (item: OutboxItem) => {
    if (item.kind === "assessment") router.push({ pathname: "/quality-assess", params: { id: item.entry.deliveryId } });
    else router.push({ pathname: DRAFT_SCREEN[item.kind], params: { draft: item.id } });
  };

  const remove = (item: OutboxItem) =>
    Alert.alert("Delete this entry?", `${item.title} was never sent. Deleting it cannot be undone.`, [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => discard(item.id) },
    ]);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Entries made offline", headerBackTitle: "Back" }} />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
        ]}
        ListHeaderComponent={
          <View className="mb-group">
            <Text className="font-body-semibold">
              {items.length === 0 ? "Nothing is waiting on this phone" : `${count(items.length, "entry", "entries")} kept on this phone`}
            </Text>
            <Text variant="caption" className="mt-inline">
              Entries made with no connection are sent by themselves when the app is opened, when you come back to it, and every{" "}
              {SEND_EVERY_SECONDS} seconds while it is open. Each is saved once. Nothing is sent while the app is closed.
            </Text>
            {waiting > 0 ? (
              <Button className="mt-item min-h-[48px]" disabled={busy} onPress={() => void sendNow()}>
                {busy ? "Sending…" : "Send now"}
              </Button>
            ) : null}
          </View>
        }
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={({ item: row }) => {
          if (row.kind === "heading")
            return (
              <View className="mt-item">
                <Text className="font-body-semibold">{row.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {row.note}
                </Text>
              </View>
            );
          if (row.kind === "sent")
            return (
              <View className="rounded-card bg-card p-inset">
                <Text variant="caption">
                  {KIND_WORDS[row.item.kind]}, entered {ugandaTime(row.item.createdAt)}
                </Text>
                <Text className="mt-inline font-body-semibold">{row.item.title}</Text>
                {row.item.detail ? (
                  <Text variant="caption" className="mt-inline">
                    {row.item.detail}
                  </Text>
                ) : null}
                <Text className="mt-stack">Sent {ugandaTime(row.item.sentAt)}</Text>
                <Text variant="caption" className="mt-inline">
                  {row.item.message}
                </Text>
              </View>
            );
          if (row.kind === "phone") {
            const { phone } = row;
            return (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{phone.staffName}</Text>
                <Text variant="caption" className="mt-inline">
                  {[phone.deviceName ?? "Phone", `last reached the system ${ugandaTime(phone.reportedAt)}`].join(", ")}
                </Text>
                <Text className="mt-stack">
                  {[
                    phone.waiting > 0 ? `${phone.waiting} waiting to be sent` : "",
                    phone.needsPerson > 0 ? `${count(phone.needsPerson, "needs", "need")} the person` : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
                {phone.entries.slice(0, 5).map((line, index) => (
                  <Text key={`${line.enteredAt}:${index}`} variant="caption" className="mt-inline">
                    {line.kind}: {line.title}, entered {ugandaTime(line.enteredAt)}
                    {line.state === "needsPerson" ? " (needs the person)" : ""}
                  </Text>
                ))}
                {phone.waiting + phone.needsPerson > 5 ? (
                  <Text variant="caption" className="mt-inline">
                    and {phone.waiting + phone.needsPerson - 5} more
                  </Text>
                ) : null}
              </View>
            );
          }
          const { item } = row;
          return (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">
                {KIND_WORDS[item.kind]}, entered {ugandaTime(item.createdAt)}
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
          );
        }}
      />
    </View>
  );
}
