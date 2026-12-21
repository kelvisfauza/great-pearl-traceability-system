import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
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
  getLunchList,
  rejectLunchList,
  releaseLunchList,
  type GetLunchListOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; list: GetLunchListOutput };
type Step = "view" | "release" | "reject";
const tabular = { fontVariant: ["tabular-nums" as const] };

export default function LunchListScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [step, setStep] = useState<Step>("view");
  const [mode, setMode] = useState<"phone" | "wallet">("phone");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id)
        return setState({
          kind: "error",
          message: "This lunch list could not be opened.",
        });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", list: await getLunchList({ id }) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "open this lunch list",
              "Lunch Allowances",
            ),
          });
      }
    },
    [id, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const list = state.kind === "ready" ? state.list : null;

  const release = async () => {
    if (busy || !list) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await releaseLunchList({
        id: list.id,
        mode,
        total: list.total,
      });
      setStep("view");
      if (answer.ok) {
        success();
        toast.show({ message: answer.message, duration: 9000 });
      } else setProblem(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setStep("view");
      setProblem(
        "We could not tell whether the lunch money was sent. Check each person below before doing anything else; do not release it again.",
      );
    } finally {
      setBusy(false);
      await load(true);
    }
  };

  const reject = async () => {
    if (busy || !list) return;
    if (!reason.trim())
      return setProblem("Give the reason for rejecting this list.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await rejectLunchList({
        id: list.id,
        reason: reason.trim(),
      });
      if (!answer.ok) return setProblem(answer.message);
      success();
      toast.show({ message: answer.message, duration: 7000 });
      setStep("view");
      setReason("");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        `${failureWords(error, "reject this list", "Lunch Allowances")} Refresh before trying again.`,
      );
    } finally {
      setBusy(false);
      await load(true);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the lunch list" className="gap-item">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[72px] rounded-card bg-muted" />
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
      {list ? (
        <View>
          <Text variant="caption">
            Lunch for {dayLabel(list.date)} · {list.state}
          </Text>
          <Text
            className="mt-inline font-display text-foreground"
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[tabular, { fontSize: 44, lineHeight: 54 }]}
          >
            {ugx(list.total)}
          </Text>
          <Text variant="caption">
            {list.people} {list.people === 1 ? "person" : "people"} at{" "}
            {ugx(list.amount)} each
          </Text>
          <View className="mt-item rounded-card bg-card p-inset">
            <Text variant="caption">Made by {list.by}</Text>
            {list.approvedBy ? (
              <Text variant="caption">Approved by {list.approvedBy}</Text>
            ) : null}
            {list.releasedBy ? (
              <Text variant="caption">Released by {list.releasedBy}</Text>
            ) : null}
            {list.note ? <Text className="mt-stack">{list.note}</Text> : null}
            {list.rejection ? (
              <Text className="mt-stack text-destructive">
                Rejected: {list.rejection}
              </Text>
            ) : null}
          </View>
          {problem ? (
            <Text
              accessibilityRole="alert"
              className="mt-item text-destructive"
            >
              {problem}
            </Text>
          ) : null}
          {step === "view" && list.actionNote ? (
            <Text className="mt-item">{list.actionNote}</Text>
          ) : null}
          {step === "view" && (list.canRelease || list.canReject) ? (
            <View className="mt-item flex-row gap-item">
              {list.canReject ? (
                <Button
                  variant="tinted"
                  className="min-h-[48px] flex-1"
                  onPress={() => {
                    setProblem(null);
                    setStep("reject");
                  }}
                >
                  Reject
                </Button>
              ) : null}
              {list.canRelease ? (
                <Button
                  className="min-h-[48px] flex-1"
                  onPress={() => {
                    setProblem(null);
                    setStep("release");
                  }}
                >
                  Release
                </Button>
              ) : null}
            </View>
          ) : null}
          {step === "release" ? (
            <View className="mt-item rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                Where should the money go?
              </Text>
              <View className="mt-item">
                <Choice
                  label="Where the lunch money goes"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "phone", label: "To phones" },
                    { value: "wallet", label: "To wallets" },
                  ]}
                />
              </View>
              <Text variant="caption" className="mt-item">
                {mode === "phone"
                  ? `Sent by GosentePay to each person's number. The company pays about ${ugx(list.phoneFees)} in fees on top.`
                  : "Added to each person's wallet. No fee now; the normal charge applies when they take it out."}
              </Text>
              <Text className="mt-item">
                {ugx(list.total)} leaves Operations for {list.people}{" "}
                {list.people === 1 ? "person" : "people"} as soon as you
                release. This cannot be undone.
              </Text>
              <View className="mt-item gap-stack">
                <Button
                  className="min-h-[48px]"
                  disabled={busy}
                  accessibilityLabel={`Release ${ugx(list.total)}`}
                  onPress={() => void release()}
                >
                  {busy ? "Sending…" : `Release ${ugx(list.total)}`}
                </Button>
                <Button
                  variant="tinted"
                  className="min-h-[48px]"
                  disabled={busy}
                  onPress={() => setStep("view")}
                >
                  Cancel
                </Button>
              </View>
            </View>
          ) : null}
          {step === "reject" ? (
            <View className="mt-item rounded-card bg-card p-inset">
              <Text className="font-body-semibold">Reason for rejecting</Text>
              <Input
                accessibilityLabel="Reason for rejecting"
                className="mt-stack min-h-[88px]"
                multiline
                textAlignVertical="top"
                value={reason}
                onChangeText={(value) => {
                  setProblem(null);
                  setReason(value);
                }}
              />
              <View className="mt-item flex-row gap-item">
                <Button
                  variant="tinted"
                  className="min-h-[48px] flex-1"
                  disabled={busy}
                  onPress={() => setStep("view")}
                >
                  Cancel
                </Button>
                <Button
                  className="min-h-[48px] flex-1"
                  disabled={busy}
                  onPress={() => void reject()}
                >
                  {busy ? "Saving…" : "Reject list"}
                </Button>
              </View>
            </View>
          ) : null}
          <Text className="mb-item mt-group font-body-semibold">
            People on this list
          </Text>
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
            title: "Lunch list",
            headerBackTitle: "Lists",
          }}
        />
        <FlatList
          data={list?.persons ?? []}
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
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => (
            <View
              accessible
              accessibilityLabel={`${item.name}, ${item.phone}, ${item.state}`}
              className="rounded-card bg-card p-inset"
            >
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-medium">{item.name}</Text>
                <Text
                  variant="caption"
                  className={item.sent ? undefined : "text-foreground"}
                >
                  {item.state}
                </Text>
              </View>
              <Text variant="caption" style={tabular}>
                {item.phone} · {ugx(item.amount)}
              </Text>
              {item.problem ? (
                <Text variant="caption" className="text-destructive">
                  {item.problem}
                </Text>
              ) : null}
            </View>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
