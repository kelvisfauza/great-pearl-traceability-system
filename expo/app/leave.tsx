import * as Crypto from "expo-crypto";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { applyForLeave, getMyLeave, type GetMyLeaveOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugandaTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { dayText, leaveDays } from "@/lib/leave-form";
import { discard, findKept, keep } from "@/lib/offline/outbox";
import { isOffline, loadSaved } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Request = GetMyLeaveOutput["requests"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetMyLeaveOutput; savedAt: string | null };

export default function LeaveScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  // Opened from Kept on this phone: the request as it was typed.
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const [kept, setKept] = useState(() => {
    const item = draft ? findKept(draft) : null;
    return item?.kind === "leave" ? item : null;
  });
  const [type, setType] = useState(kept?.entry.type ?? "");
  const [start, setStart] = useState(kept?.entry.start ?? "");
  const [end, setEnd] = useState(kept?.entry.end ?? "");
  const [reason, setReason] = useState(kept?.entry.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        // The last loaded requests stay on the phone, so leave can be asked for with no connection.
        const answer = await loadSaved("leave-desk", getMyLeave);
        setState({ kind: "ready", desk: answer.data, savedAt: answer.savedAt });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load your leave requests", "Apply for Leave") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const days = leaveDays(start, end);

  const send = async () => {
    if (busy) return;
    if (!type) return setProblem("Choose the type of leave.");
    if (days === null) return setProblem("Enter the first and last day as YYYY-MM-DD, with the last day on or after the first.");
    const entry = reason.trim() ? { type, start, end, reason: reason.trim() } : { type, start, end };
    const clear = () => {
      setKept(null);
      setType("");
      setStart("");
      setEnd("");
      setReason("");
    };
    /** No connection: the request stays on this phone and is sent later; the same days are never asked for twice. */
    const keepOnPhone = () => {
      const stored = keep({
        id: kept?.id ?? Crypto.randomUUID(),
        kind: "leave",
        state: "waiting",
        title: `${type}, ${days} ${days === 1 ? "day" : "days"}`,
        detail: `${dayLabel(start)} to ${dayLabel(end)}`,
        createdAt: kept?.createdAt ?? new Date().toISOString(),
        message: null,
        entry,
      });
      if (!stored) return setProblem("We could not keep the request on this phone. Check your connection and try again.");
      success();
      setNotice("Kept on this phone. It is sent for approval when the connection returns.");
      clear();
    };
    setProblem(null);
    setNotice(null);
    if (state.kind === "ready" && state.savedAt !== null) return keepOnPhone();
    setBusy(true);
    try {
      const answer = await applyForLeave(entry);
      if (!answer.ok) return setProblem(answer.message);
      success();
      if (kept) discard(kept.id);
      setNotice(answer.message);
      clear();
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      if (isOffline(error)) return keepOnPhone();
      setProblem(`${failureWords(error, "send your leave request", "Apply for Leave")} Check the list below before sending it again.`);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your leave" className="gap-item">
          {[0, 1].map((i) => (
            <View key={i} className="min-h-[120px] rounded-card bg-muted" />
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
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      {desk ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">New leave request</Text>
          <Text variant="caption" className="mt-inline">
            Applying as {desk.applyingAs}. It goes to Admin for approval.
          </Text>
          <View className="mt-item">
            <Choice label="Type of leave" wrap value={type} onChange={setType} options={desk.types.map((value) => ({ value, label: value }))} />
          </View>
          <View className="mt-item flex-row gap-item">
            <View className="flex-1">
              <Text variant="caption">First day</Text>
              <Input
                accessibilityLabel="First day of leave"
                className="mt-inline"
                placeholder="YYYY-MM-DD"
                keyboardType="number-pad"
                value={start}
                onChangeText={(value) => { setProblem(null); setStart(dayText(value)); }}
              />
            </View>
            <View className="flex-1">
              <Text variant="caption">Last day</Text>
              <Input
                accessibilityLabel="Last day of leave"
                className="mt-inline"
                placeholder="YYYY-MM-DD"
                keyboardType="number-pad"
                value={end}
                onChangeText={(value) => { setProblem(null); setEnd(dayText(value)); }}
              />
            </View>
          </View>
          {days !== null ? (
            <Text variant="caption" className="mt-stack">
              {dayLabel(start)} to {dayLabel(end)}: {days} {days === 1 ? "day" : "days"}
            </Text>
          ) : null}
          <Input
            accessibilityLabel="Reason for leave"
            className="mt-item min-h-[88px]"
            placeholder="Reason (optional)"
            multiline
            textAlignVertical="top"
            value={reason}
            onChangeText={setReason}
          />
          {problem ? (
            <Text accessibilityRole="alert" className="mt-item text-destructive">
              {problem}
            </Text>
          ) : null}
          {notice ? <Text className="mt-item">{notice}</Text> : null}
          <Button className="mt-item min-h-[48px]" disabled={busy} onPress={() => void send()}>
            {busy ? "Sending…" : state.kind === "ready" && state.savedAt !== null ? "Keep on this phone" : "Send leave request"}
          </Button>
        </View>
      ) : null}
      {desk ? <Text className="mb-item mt-group font-body-semibold">Your leave requests</Text> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Apply for Leave", headerBackTitle: "Back" }} />
        <FlatList
          data={desk?.requests ?? []}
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
          ListHeaderComponent={header}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            desk ? (
              <View className="rounded-card bg-card p-inset">
                <Text variant="caption">You have not asked for leave yet. Requests you send appear here with their status.</Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
          renderItem={({ item }) => <RequestCard request={item} />}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}

function RequestCard({ request }: { request: Request }) {
  return (
    <View accessible accessibilityLabel={`${request.type}, ${request.state}`} className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">{request.type}</Text>
        <Text variant="caption" className={request.waiting ? "text-foreground" : undefined}>
          {request.state}
        </Text>
      </View>
      {request.start && request.end ? (
        <Text variant="caption" className="mt-inline">
          {dayLabel(request.start)} to {dayLabel(request.end)}, {request.days} {request.days === 1 ? "day" : "days"}
        </Text>
      ) : null}
      {request.reason ? <Text variant="caption">{request.reason}</Text> : null}
      <Text variant="caption">Sent {ugandaTime(request.requestedAt)}</Text>
    </View>
  );
}
