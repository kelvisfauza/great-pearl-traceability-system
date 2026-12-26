import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { decideOnboarding, listOnboardingReviews, type ListOnboardingReviewsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Review = ListOnboardingReviewsOutput["waiting"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: ListOnboardingReviewsOutput };

// An administrator reads the details a new staff member sent, then approves them or sends them back.
export default function HrReviewsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [sendingBack, setSendingBack] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", data: await listOnboardingReviews() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load the details to review", "new staff details") });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;

  const decide = async (item: Review, approve: boolean) => {
    if (busy) return;
    if (!approve && !note.trim()) return setProblem("Say what needs correcting, so the person knows what to change.");
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await decideOnboarding({ employeeId: item.employeeId, approve, ...(approve ? {} : { note: note.trim() }) });
      if (!answer.ok) setProblem(answer.message);
      else {
        success();
        setNotice(answer.message);
        setSendingBack(null);
        setNote("");
      }
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not tell whether that was saved. Pull down to refresh before deciding again.");
    } finally {
      setBusy(false);
    }
  };

  const data = state.kind === "ready" ? state.data : null;
  const rows: Review[] = data ? [...data.waiting, ...data.notSent, ...data.decided] : [];
  const stage = (item: Review) =>
    item.status === "submitted" ? `Sent ${item.submittedAt ? ugandaDateTime(item.submittedAt) : ""}` : item.status === "approved" ? `Approved${item.reviewedBy ? ` by ${item.reviewedBy}` : ""}` : item.status === "sent_back" ? "Sent back for correction" : "Has not filled in their details yet";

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
        <View accessibilityLabel="Loading" className="gap-stack">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[80px] rounded-card bg-muted" />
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
      {data && rows.length === 0 ? (
        <View className="rounded-card bg-card p-inset">
          <Text>No new staff details yet.</Text>
          <Text variant="caption" className="mt-inline">
            When a new person signs in for the first time and sends their details, they appear here.
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "New staff details", headerBackTitle: "Back" }} />
        <FlatList
          data={rows}
          keyExtractor={(row) => row.employeeId}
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
          renderItem={({ item }) => {
            const shown = open === item.employeeId;
            return (
              <View className="rounded-card bg-card">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}. ${stage(item)}`}
                  accessibilityState={{ expanded: shown }}
                  disabled={item.answers.length === 0}
                  onPress={() => setOpen(shown ? null : item.employeeId)}
                  className="min-h-[64px] justify-center p-inset active:opacity-70"
                >
                  <Text className="font-body-semibold">{item.name}</Text>
                  <Text variant="caption">{[item.position, item.department, item.email].filter(Boolean).join(" · ")}</Text>
                  <Text variant="caption" className="mt-inline">
                    {stage(item)}
                    {item.status === "sent_back" && item.note ? `: ${item.note}` : ""}
                  </Text>
                </Pressable>
                {shown ? (
                  <View className="px-inset pb-inset">
                    {item.answers.map((section) => (
                      <View key={section.title} className="mt-stack">
                        <Text className="font-body-semibold">{section.title}</Text>
                        {section.rows.map((row) => (
                          <View key={row.label} className="mt-inline">
                            <Text variant="caption">{row.label}</Text>
                            <Text selectable>{row.value}</Text>
                          </View>
                        ))}
                      </View>
                    ))}
                    {item.status !== "submitted" ? null : sendingBack === item.employeeId ? (
                      <View className="mt-item">
                        <Input accessibilityLabel="What needs correcting" placeholder="What needs correcting" value={note} onChangeText={setNote} editable={!busy} />
                        <View className="mt-stack flex-row gap-stack">
                          <Button variant="ghost" className="min-h-[48px] flex-1" disabled={busy} onPress={() => { setSendingBack(null); setNote(""); setProblem(null); }}>
                            Cancel
                          </Button>
                          <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => void decide(item, false)}>
                            {busy ? "Saving…" : "Send back"}
                          </Button>
                        </View>
                      </View>
                    ) : (
                      <View className="mt-item flex-row gap-stack">
                        <Button variant="tinted" className="min-h-[48px] flex-1" disabled={busy} onPress={() => { setSendingBack(item.employeeId); setProblem(null); }}>
                          Send back
                        </Button>
                        <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => void decide(item, true)}>
                          {busy ? "Saving…" : "Approve"}
                        </Button>
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
