import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, decideAssessmentApproval, listAssessmentApprovals, type ListAssessmentApprovalsOutput } from "@/lib/api.gen";
import { parsePrice } from "@/lib/assessment-form";
import { dayLabel, kg, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Item = ListAssessmentApprovalsOutput["waiting"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; retry: boolean }
  | { kind: "ready"; item: Item };

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-body-medium">{children}</Text>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-[45%] flex-1">
      <Text variant="caption">{label}</Text>
      <Text className="font-body-medium">{value}</Text>
    </View>
  );
}

const percent = (value: number | null) => (value === null ? "Not recorded" : `${value}%`);

export default function ApproveAssessmentScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its buttons.
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);
  const colors = useThemeColors();
  const toast = useToast();
  const ready = phase.kind === "ready";

  const [state, setState] = useState<State>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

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
    listAssessmentApprovals()
      .then((list) => {
        if (!current) return;
        const item = list.waiting.find((row) => row.id === id);
        if (!list.canApprove)
          return setState({ kind: "error", message: "Only the Head of Quality can review submitted assessments.", retry: false });
        if (!item)
          return setState({ kind: "error", message: "This assessment is no longer waiting for approval.", retry: false });
        setState({ kind: "ready", item });
        setPrice(item.submittedPricePerKg > 0 ? String(item.submittedPricePerKg) : "");
      })
      .catch((error: unknown) => {
        if (!current || signedOut(error)) return;
        setState({
          kind: "error",
          retry: true,
          message:
            error instanceof ApiError && error.status === 403
              ? "Your account does not have access to Quality Control."
              : error instanceof BackendUnavailableError
                ? "Quality approvals are not available here."
                : "We could not open this assessment. Check your connection and try again.",
        });
      });
    return () => {
      current = false;
    };
  }, [id, ready, round, signedOut]);

  if (!ready) return <Redirect href="/" />;
  if (!id) return <Redirect href="/quality-approvals" />;

  const item = state.kind === "ready" ? state.item : null;
  const typedPrice = parsePrice(price);
  const changedPrice = item !== null && typedPrice !== null && typedPrice !== item.submittedPricePerKg;

  const decide = async (decision: "approve" | "reject") => {
    if (busy || !item) return;
    if (decision === "approve" && typedPrice === null)
      return setProblem("Enter the approved price per kilogram, for example 14000.");
    if (decision === "reject" && !notes.trim()) {
      setRejecting(false);
      return setProblem("Write the reason for the rejection in the review notes.");
    }
    setBusy(decision);
    setProblem(null);
    try {
      const answer = await decideAssessmentApproval({
        assessmentId: item.id,
        decision,
        seenPricePerKg: item.submittedPricePerKg,
        ...(decision === "approve" && typedPrice !== null ? { pricePerKg: typedPrice } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      if (!answer.ok) {
        // Refused by the existing checks: say why, and keep what was typed.
        setRejecting(false);
        return setProblem(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 8000 });
      if (router.canGoBack()) router.back();
      else router.replace("/quality-approvals");
    } catch (error) {
      if (signedOut(error)) return;
      setRejecting(false);
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Only the Head of Quality can review submitted assessments."
          : "We could not confirm the decision. Go back and check the list before deciding again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const approveLabel = typedPrice === null ? "Approve" : `Approve at ${ugx(typedPrice)}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Review assessment", headerBackTitle: "Approvals" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: item ? space.group : insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading assessment" className="gap-stack">
            <View className="min-h-[96px] rounded-card bg-muted" />
            <View className="min-h-[200px] rounded-card bg-muted" />
            <View className="min-h-[52px] rounded-card bg-muted" />
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{state.message}</Text>
            {state.retry ? (
              <Button className="mt-item" onPress={() => setRound((n) => n + 1)}>
                Try again
              </Button>
            ) : (
              <Button
                variant="tinted"
                className="mt-item"
                onPress={() => (router.canGoBack() ? router.back() : router.replace("/quality-approvals"))}
              >
                Back to approvals
              </Button>
            )}
          </View>
        ) : null}
        {item ? (
          <>
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{item.supplier}</Text>
              <Text variant="caption" className="mt-inline">
                {[item.coffeeType, `batch ${item.batchNumber}`].filter(Boolean).join(", ")}
              </Text>
              <Text variant="caption">
                {item.kilograms === null
                  ? "Not linked to a delivery"
                  : `${kg(item.kilograms)}${item.bags === null ? "" : `, ${item.bags} bags`}`}
              </Text>
              <Text variant="caption">
                Assessed {dayLabel(item.assessedOn)} by {item.assessedBy}
                {item.physicallyAssessedBy ? `, physically by ${item.physicallyAssessedBy}` : ""}
              </Text>
              {item.rejectedLot ? (
                <Text className="mt-stack font-body-semibold text-destructive">
                  The readings were over a rejection limit when this was entered.
                </Text>
              ) : null}
            </View>

            <Label>Readings</Label>
            <View accessibilityLabel="Readings" className="flex-row flex-wrap gap-item rounded-card bg-card p-inset">
              <Fact label="Moisture" value={percent(item.moisture)} />
              <Fact label="Outturn" value={percent(item.outturn)} />
              <Fact label="Group 1 defects" value={percent(item.group1)} />
              <Fact label="Group 2 defects" value={percent(item.group2)} />
              <Fact label="Below 12" value={percent(item.below12)} />
              <Fact label="Foreign matter" value={percent(item.foreignMatter)} />
              <Fact label="Pods" value={percent(item.pods)} />
              <Fact label="Husks" value={percent(item.husks)} />
              <Fact label="Stones" value={percent(item.stones)} />
              <Fact label="Paper form" value={item.formNumber ?? "Not recorded"} />
            </View>
            <Text variant="caption" className="mt-stack">
              {item.samplingOrderNumber ? `Priced from sampling order ${item.samplingOrderNumber}. ` : ""}
              {item.analysisFileAttached
                ? "A stamped analysis form is attached; open it on the website."
                : "No stamped analysis form is attached."}
            </Text>
            {item.comments || item.note ? (
              <View className="mt-item rounded-card bg-card p-inset">
                {item.comments ? <Text>{item.comments}</Text> : null}
                {item.note ? (
                  <Text variant="caption" className={item.comments ? "mt-inline" : ""}>
                    {item.note}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Label>Approved price per kg (UGX)</Label>
            <Input
              accessibilityLabel="Approved price per kg"
              placeholder="0"
              keyboardType="number-pad"
              value={price}
              onChangeText={(value) => {
                setPrice(value);
                setProblem(null);
              }}
            />
            <Text variant="caption" className="mt-stack">
              Submitted at {ugx(item.submittedPricePerKg)} per kg.
              {changedPrice ? " Approving saves your changed price." : ""}
            </Text>

            <Label>Review notes</Label>
            <Input
              accessibilityLabel="Review notes"
              placeholder="Reason for a changed price or a rejection"
              multiline
              className="min-h-[88px]"
              style={{ textAlignVertical: "top" }}
              value={notes}
              onChangeText={(value) => {
                setNotes(value);
                setProblem(null);
              }}
            />
          </>
        ) : null}
      </ScrollView>
      {item ? (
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
                <Text className="mb-item">
                  Reject batch {item.batchNumber}? No price is saved, and the lot goes to the administrator as rejected.
                </Text>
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
              <>
                {typedPrice !== null && item.kilograms !== null ? (
                  <Text variant="caption" className="mb-item">
                    {ugx(typedPrice * item.kilograms)} for {kg(item.kilograms)}. Approving is final: Finance can pay this
                    delivery at this price.
                  </Text>
                ) : null}
                <View className="flex-row gap-stack">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reject"
                    disabled={busy !== null}
                    onPress={() => {
                      if (!notes.trim()) return setProblem("Write the reason for the rejection in the review notes.");
                      setProblem(null);
                      setRejecting(true);
                    }}
                    className="min-h-[52px] items-center justify-center rounded-control bg-input px-5 active:bg-secondary"
                  >
                    <Text className="font-body-semibold text-destructive">Reject</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={approveLabel}
                    accessibilityState={{ disabled: busy !== null, busy: busy === "approve" }}
                    disabled={busy !== null}
                    onPress={() => void decide("approve")}
                    className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Text className="font-body-semibold text-primary-foreground">{approveLabel}</Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
