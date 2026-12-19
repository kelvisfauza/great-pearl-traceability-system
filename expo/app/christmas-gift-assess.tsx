import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { assessChristmasGift, getChristmasGifts, type GetChristmasGiftsOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { giftAmount, scoreNumber, scoreText } from "@/lib/gift-form";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Person = GetChristmasGiftsOutput["staff"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; staff: Person[]; canAssess: boolean };

export default function ChristmasGiftAssessScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ employeeId?: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [who, setWho] = useState<string | null>(typeof params.employeeId === "string" ? params.employeeId : null);
  const [score, setScore] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const desk = await getChristmasGifts();
      setState({ kind: "ready", staff: desk.staff, canAssess: desk.canAssess });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load the staff list", "Christmas Gifts") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const staff = state.kind === "ready" ? state.staff : [];
  const person = staff.find((entry) => entry.id === who) ?? null;
  const value = scoreNumber(score);
  const amount = value === null ? null : giftAmount(value);

  const send = async () => {
    if (busy || !person) return;
    if (value === null || amount === null) return setProblem("Enter the 2026 performance score as a percentage from 0 to 100, with at most two decimals.");
    if (evidence.trim().length < 10) return setProblem("Write the 2026 assessment and supporting evidence (at least 10 characters).");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await assessChristmasGift({ employeeId: person.id, score: value, evidence: evidence.trim(), seenAmount: amount });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(`${failureWords(error, "send the assessment", "Christmas Gifts")} Check the Christmas Gifts list before sending it again.`);
    } finally {
      setBusy(false);
    }
  };

  const title = <Stack.Screen options={{ headerShown: true, title: "Assess an employee", headerBackTitle: "Gifts" }} />;
  const pad = { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin };

  // Choosing the employee comes first; the list is everyone active who has no 2026 assessment yet.
  if (state.kind === "ready" && state.canAssess && !person && !done) {
    return (
      <View className="flex-1 bg-background">
        {title}
        <FlatList
          data={staff}
          keyExtractor={(entry) => entry.id}
          contentInsetAdjustmentBehavior="automatic"
          ListHeaderComponent={
            <Text variant="caption" className="mb-item">
              {who ? "That employee already has a 2026 assessment or cannot be assessed by you. Choose someone else." : "Choose the employee to assess. Staff who already have a 2026 assessment are not listed."}
            </Text>
          }
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">Every active employee you can assess already has a 2026 assessment.</Text>
            </View>
          }
          contentContainerStyle={[readable, pad, { paddingBottom: insets.bottom + space.group }]}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Assess ${item.name}`}
              onPress={() => {
                setProblem(null);
                setWho(item.id);
              }}
              className="min-h-[52px] justify-center rounded-card bg-card px-inset active:bg-secondary"
            >
              <Text>{item.name}</Text>
            </Pressable>
          )}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        {title}
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, pad, { paddingBottom: space.group }]}>
          {state.kind === "loading" ? <View accessibilityLabel="Loading the staff list" className="min-h-[220px] rounded-card bg-muted" /> : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}
          {state.kind === "ready" && !state.canAssess ? (
            <View className="rounded-card bg-card p-inset">
              <Text>Only an Administrator can assess Christmas gifts.</Text>
            </View>
          ) : null}
          {done ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done}</Text>
              <Button className="mt-item min-h-[48px]" onPress={() => router.back()}>
                Back to Christmas Gifts
              </Button>
            </View>
          ) : null}
          {person && !done ? (
            <View className="gap-item">
              <View className="rounded-card bg-card p-inset">
                <Text variant="caption">Employee</Text>
                <Text className="mt-inline font-body-semibold">{person.name}</Text>
                <Button variant="ghost" className="mt-inline self-start" onPress={() => setWho(null)}>
                  Choose someone else
                </Button>
              </View>
              <View>
                <Text variant="caption">Approved 2026 performance score (%)</Text>
                <Input
                  accessibilityLabel="Performance score"
                  className="mt-inline"
                  keyboardType="decimal-pad"
                  placeholder="0 to 100"
                  value={score}
                  onChangeText={(text) => {
                    setProblem(null);
                    setScore(scoreText(text));
                  }}
                />
                <Text className="mt-stack font-body-semibold">Gift: {amount === null ? "not worked out yet" : ugx(amount)}</Text>
                <Text variant="caption">UGX 2,000 for each percentage point, up to UGX 200,000.</Text>
              </View>
              <View>
                <Text variant="caption">2026 assessment and supporting evidence</Text>
                <Input
                  accessibilityLabel="Assessment and evidence"
                  className="mt-inline min-h-[120px]"
                  placeholder="What this score is based on, for the whole of 2026"
                  multiline
                  textAlignVertical="top"
                  maxLength={5000}
                  value={evidence}
                  onChangeText={(text) => {
                    setProblem(null);
                    setEvidence(text);
                  }}
                />
              </View>
              <Text variant="caption">A different approver must approve this before the gift can be opened. An assessment cannot be changed once sent.</Text>
            </View>
          ) : null}
        </ScrollView>
        {person && !done ? <PinnedBar label="Send for approval" busy={busy} problem={problem} onPress={() => void send()} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
