import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { decidePasswordReset, listPasswordResets, type ListPasswordResetsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Reset = ListPasswordResetsOutput["waiting"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: ListPasswordResetsOutput };

// Administrators approve or reject the password resets staff asked for; a new password works only once approved.
export default function PasswordResetsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await listPasswordResets() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the password resets", "password resets") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;

  const decide = async (item: Reset, approve: boolean) => {
    if (busy) return;
    if (!approve && !reason.trim()) return setProblem("Give a reason for rejecting, so the person knows what to do.");
    setBusy(item.id);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await decidePasswordReset({ id: item.id, approve, ...(approve ? {} : { reason: reason.trim() }) });
      if (!answer.ok) setProblem(answer.message);
      else {
        success();
        setNotice(answer.message);
        setRejecting(null);
        setReason("");
      }
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not tell whether that was saved. Pull down to refresh before deciding again.");
    } finally {
      setBusy(null);
    }
  };

  const data = state.kind === "ready" ? state.data : null;
  const rows: Reset[] = data ? [...data.waiting, ...data.decided] : [];

  const header = (
    <View>
      {notice ? (
        <View accessibilityRole="alert" className="mb-item rounded-card bg-primary/10 p-inset">
          <Text>{notice}</Text>
        </View>
      ) : null}
      {problem ? (
        <View accessibilityRole="alert" className="mb-item rounded-card bg-destructive/10 p-inset">
          <Text className="text-destructive">{problem}</Text>
        </View>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading password resets" className="gap-stack">
          {[0, 1, 2].map((i) => (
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
      {data && data.waiting.length === 0 ? (
        <View className="mb-item rounded-card bg-card p-inset">
          <Text>No password reset is waiting.</Text>
          <Text variant="caption" className="mt-inline">
            When someone resets their password in the app, it appears here for you to approve.
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Password resets", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group, gap: space.stack }]}
          ListHeaderComponent={header}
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
          renderItem={({ item }) => (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{item.name}</Text>
              <Text variant="caption">
                {[item.department, item.email].filter(Boolean).join(" · ")}
              </Text>
              <Text variant="caption" className="mt-inline">
                Asked {ugandaDateTime(item.requestedAt)}
              </Text>
              {item.status !== "pending" ? (
                <Text className="mt-stack">
                  {item.status === "approved" ? "Approved" : "Rejected"}
                  {item.decidedBy ? ` by ${item.decidedBy}` : ""}
                  {item.decidedAt ? `, ${ugandaDateTime(item.decidedAt)}` : ""}
                  {item.reason ? `. ${item.reason}` : ""}
                </Text>
              ) : !item.canDecide ? (
                <Text className="mt-stack">This is your own reset. Another administrator must decide it.</Text>
              ) : rejecting === item.id ? (
                <View className="mt-stack">
                  <Input accessibilityLabel="Reason for rejecting" placeholder="Reason for rejecting" value={reason} onChangeText={setReason} editable={!busy} />
                  <View className="mt-stack flex-row gap-stack">
                    <Button variant="ghost" className="min-h-[48px] flex-1" disabled={Boolean(busy)} onPress={() => { setRejecting(null); setReason(""); setProblem(null); }}>
                      Cancel
                    </Button>
                    <Button className="min-h-[48px] flex-1" disabled={Boolean(busy)} onPress={() => void decide(item, false)}>
                      {busy === item.id ? "Saving…" : "Reject reset"}
                    </Button>
                  </View>
                </View>
              ) : (
                <View className="mt-stack">
                  <Text variant="caption">Approve only if you are sure this person asked. Call them if in doubt.</Text>
                  <View className="mt-stack flex-row gap-stack">
                    <Button variant="tinted" className="min-h-[48px] flex-1" disabled={Boolean(busy)} onPress={() => { setRejecting(item.id); setProblem(null); }}>
                      Reject
                    </Button>
                    <Button className="min-h-[48px] flex-1" disabled={Boolean(busy)} onPress={() => void decide(item, true)}>
                      {busy === item.id ? "Saving…" : "Approve"}
                    </Button>
                  </View>
                </View>
              )}
            </View>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
