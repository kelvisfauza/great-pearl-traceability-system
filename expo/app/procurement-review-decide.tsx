import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, decideProcurementReview, type GetProcurementReviewOutput } from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Request = GetProcurementReviewOutput["queue"][number];
type Decision = "clear" | "reject";

/** The request handed over by the list; anything that does not read as one sends the person back to the list. */
function parse(text: string | undefined): Request | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Request;
    return typeof value?.key === "string" && typeof value.title === "string" ? value : null;
  } catch {
    return null;
  }
}

export default function ProcurementReviewDecideScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ item?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its buttons.
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);
  const colors = useThemeColors();
  const toast = useToast();
  const request = useMemo(() => parse(params.item), [params.item]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<Decision | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  if (!request) return <Redirect href="/procurement-review" />;
  const amount = request.amount === null ? "No amount" : ugx(request.amount);

  const decide = async (decision: Decision) => {
    if (busy) return;
    const text = notes.trim();
    if (decision === "reject" && !text) {
      setRejecting(false);
      return setProblem("Write the reason for rejecting this request.");
    }
    setBusy(decision);
    setProblem(null);
    try {
      const answer = await decideProcurementReview({
        key: request.key,
        decision,
        seenAmount: request.amount,
        ...(text ? { notes: text } : {}),
      });
      // Nothing saved: say why, and keep what was typed.
      if (!answer.ok) {
        setRejecting(false);
        return setProblem(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 7000 });
      if (router.canGoBack()) router.back();
      else router.replace("/procurement-review");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      setRejecting(false);
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account does not have access to Procurement Review."
          : error instanceof ApiError && error.status === 404
            ? "That request no longer exists."
            : "We could not tell whether the decision was saved. Go back and refresh the list before trying again.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Review request", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <Text variant="caption">{request.kind}</Text>
        <Text className="mt-inline font-body-semibold">{request.title}</Text>
        <Text
          accessibilityLabel={`Amount ${amount}`}
          className="mt-stack font-display text-foreground"
          style={{ fontSize: 32, lineHeight: 40 }}
        >
          {amount}
        </Text>
        <Text variant="caption" className="mt-stack">
          {[request.requestedBy, request.department, ugandaTime(request.filedAt)].filter(Boolean).join(", ")}
        </Text>
        {request.description ? (
          <View className="mt-group rounded-card bg-card p-inset">
            <Text>{request.description}</Text>
          </View>
        ) : null}
        {request.sentBack ? (
          <View className="mt-item rounded-card bg-card p-inset">
            <Text className="font-body-medium">
              Sent back{request.sentBack.by ? ` by ${request.sentBack.by}` : ""}
              {request.sentBack.times > 1 ? ` (${request.sentBack.times} times)` : ""}
            </Text>
            <Text variant="caption" className="mt-inline">
              What to change: {request.sentBack.reason ?? "See the administrator's instructions"}
            </Text>
          </View>
        ) : null}
        <Text className="mb-stack mt-group font-body-medium">Observations</Text>
        <Input
          accessibilityLabel="Observations"
          placeholder="What did you check or find? Needed to reject."
          multiline
          className="min-h-[120px]"
          style={{ textAlignVertical: "top" }}
          value={notes}
          onChangeText={(text) => {
            setNotes(text);
            setProblem(null);
          }}
        />
        <Text variant="caption" className="mt-group">
          {request.onWebsite ? `${request.onWebsite} ` : ""}
          The decision is final and all administrators are told by email and text. To correct the amount or details, or
          to send it to one administrator, use the website.
        </Text>
      </ScrollView>
      <View
        onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
        className="border-t-hairline border-border bg-background"
        style={{
          paddingTop: space.item,
          paddingBottom: insets.bottom + space.item,
          paddingLeft: insets.left + space.margin,
          paddingRight: insets.right + space.margin,
        }}
      >
        <View style={readable}>
          {problem ? (
            <Text accessibilityRole="alert" className="mb-item text-destructive">
              {problem}
            </Text>
          ) : null}
          {rejecting ? (
            <>
              <Text className="mb-item">Reject this request? It cannot be changed afterwards.</Text>
              <View className="flex-row gap-stack">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Keep it waiting"
                  disabled={busy !== null}
                  onPress={() => setRejecting(false)}
                  className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-input px-4 active:bg-secondary"
                >
                  <Text className="font-body-semibold">Keep it waiting</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Yes, reject"
                  accessibilityState={{ disabled: busy !== null, busy: busy === "reject" }}
                  disabled={busy !== null}
                  onPress={() => void decide("reject")}
                  className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-destructive px-4 active:bg-destructive/90"
                >
                  {busy === "reject" ? (
                    <ActivityIndicator color={colors.destructiveForeground} />
                  ) : (
                    <Text className="font-body-semibold text-destructive-foreground">Yes, reject</Text>
                  )}
                </Pressable>
              </View>
            </>
          ) : (
            <View className="flex-row gap-stack">
              {request.canReject ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reject"
                  disabled={busy !== null}
                  onPress={() => {
                    if (!notes.trim()) return setProblem("Write the reason for rejecting this request.");
                    setProblem(null);
                    setRejecting(true);
                  }}
                  className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-input px-4 active:bg-secondary"
                >
                  <Text className="font-body-semibold text-destructive">Reject</Text>
                </Pressable>
              ) : null}
              {request.canClear ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear for admin approval"
                  accessibilityState={{ disabled: busy !== null, busy: busy === "clear" }}
                  disabled={busy !== null}
                  onPress={() => void decide("clear")}
                  className="min-h-[52px] flex-[2] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                >
                  {busy === "clear" ? (
                    <ActivityIndicator color={colors.primaryForeground} />
                  ) : (
                    <Text className="font-body-semibold text-primary-foreground">Clear for admin approval</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
