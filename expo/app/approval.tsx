import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, decidePendingApproval } from "@/lib/api.gen";
import { loadApprovals, removeApproval, useApprovals } from "@/lib/approvals-store";
import { ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { confirmOnPhone } from "@/lib/quick-signin";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Step = "view" | "reject" | "confirmApprove" | "confirmLoan" | "confirmNotice" | "pay";
type Provider = "gosente" | "yo" | "cash";
const PROVIDERS: readonly { value: Provider; label: string }[] = [
  { value: "gosente", label: "GosentePay" },
  { value: "yo", label: "Yo Payments" },
  { value: "cash", label: "Cash" },
];

export default function ApprovalScreen() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const approvals = useApprovals();
  const [step, setStep] = useState<Step>("view");
  const [reason, setReason] = useState("");
  const [provider, setProvider] = useState<Provider>("gosente");
  const [paperRef, setPaperRef] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The decision bar claims its height, so a confirmation rises above the buttons of the next request.
  const [barHeight, setBarHeight] = useState(0);
  useToastClearance(barHeight);
  const ready = phase.kind === "ready";

  const refused = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        void recheckSession();
        return true;
      }
      return false;
    },
    [recheckSession],
  );

  // Opened directly (a reload), the list has not been read yet.
  useEffect(() => {
    if (ready && approvals.kind === "idle") loadApprovals(false).catch(refused);
  }, [approvals.kind, ready, refused]);

  if (!ready) return <Redirect href="/" />;

  const item = approvals.kind === "ready" ? approvals.items.find((entry) => entry.ref === ref) : undefined;

  const decide = async (decision: "approve" | "reject") => {
    if (!item || busy) return;
    const why = reason.trim();
    if (decision === "reject" && !why) {
      setProblem("Give a reason for rejecting this request.");
      return;
    }
    const paying = decision === "approve" && item.pay !== null;
    if (paying && item.pay?.needsRef && !paperRef.trim()) {
      setProblem(`Enter the reference printed on the ${item.type} paper before paying.`);
      return;
    }
    if (paying && provider !== "cash" && !item.pay?.phone) {
      setProblem("This request has no valid mobile money number saved. Pay it in cash, or release it on the website.");
      return;
    }
    setBusy(decision);
    setProblem(null);
    try {
      // With fingerprint sign-in on, an approval or a release of money is confirmed the same way first.
      if (decision === "approve" && phase.kind === "ready") {
        const confirmed = await confirmOnPhone(phase.staff.email, paying ? "Confirm to release this money" : "Confirm this approval");
        if (confirmed === "cancelled") {
          setProblem("Confirm with your fingerprint or face to approve this request.");
          return;
        }
      }
      const result = await decidePendingApproval({
        ref: item.ref,
        decision,
        version: item.version,
        ...(decision === "reject" ? { reason: why } : {}),
        ...(paying ? { provider, ...(paperRef.trim() ? { documentRef: paperRef.trim() } : {}) } : {}),
        ...(decision === "approve" && item.loan ? { shownAmount: item.loan.receives } : {}),
      });
      if (!result.ok) {
        // The existing rules refused it: say why and read the list again, in case the request moved on.
        setProblem(result.message);
        setStep("view");
        loadApprovals(true).catch(refused);
        return;
      }
      success();
      toast.show({ message: result.message, duration: paying || item.loan || item.confirm ? 9000 : 4000 });
      removeApproval(item.ref);
      if (router.canGoBack()) router.back();
      else router.replace("/approvals");
    } catch (error) {
      if (refused(error)) return;
      // After a payment was asked for, an answer that never arrived may still have paid.
      setProblem(
        decision === "approve" && item.pay !== null
          ? "We could not tell whether this went through. Do not try again: refresh the list, and if the request is gone check the payment on the website."
          : "We could not save your decision. Check your connection and try again.",
      );
      if (decision === "approve" && item.pay !== null) {
        setStep("view");
        loadApprovals(true).catch(refused);
      }
    } finally {
      setBusy(null);
    }
  };

  const title = <Stack.Screen options={{ headerShown: true, title: "Request", headerBackTitle: "Approvals" }} />;

  if (!item) {
    const waiting = approvals.kind === "loading" || approvals.kind === "idle";
    return (
      <View className="flex-1 bg-background p-margin">
        {title}
        {waiting ? (
          <View accessibilityLabel="Loading request" className="gap-stack">
            <View className="min-h-[96px] rounded-card bg-muted" />
            <View className="min-h-[160px] rounded-card bg-muted" />
          </View>
        ) : (
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">
              {approvals.kind === "error" ? approvals.message : "This request is no longer waiting for your decision"}
            </Text>
            <Button className="mt-item" onPress={() => router.replace("/approvals")}>
              Back to approvals
            </Button>
          </View>
        )}
      </View>
    );
  }

  const facts = [
    { label: "Requested by", value: item.requestedBy },
    ...(item.department ? [{ label: "Department", value: item.department }] : []),
    { label: "Waiting for", value: item.stage },
    ...(item.submittedAt ? [{ label: "Submitted", value: ugandaTime(item.submittedAt) }] : []),
    ...item.facts,
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      {title}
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
        <Text variant="caption">{item.type}</Text>
        {item.amount !== null ? (
          <Text
            accessibilityLabel={`Amount ${ugx(item.amount)}`}
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 34, lineHeight: 42 }}
          >
            {ugx(item.amount)}
          </Text>
        ) : null}
        <Text accessibilityRole="header" className="mt-stack font-body-semibold text-lg">
          {item.title}
        </Text>
        {item.description ? <Text className="mt-stack">{item.description}</Text> : null}

        <View className="mt-group rounded-card bg-card px-inset">
          {facts.map((fact, index) => (
            <View
              key={fact.label}
              className={`min-h-[48px] flex-row items-center gap-item py-item ${index > 0 ? "border-t-hairline border-border" : ""}`}
            >
              <Text variant="caption" className="w-[120px]">
                {fact.label}
              </Text>
              <Text className="flex-1 text-right">{fact.value}</Text>
            </View>
          ))}
        </View>

        {item.note ? (
          <Text variant="caption" className="mt-item">
            {item.note}
          </Text>
        ) : null}
      </ScrollView>

      {item.canApprove || item.canReject || problem ? (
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
              <Text accessibilityLiveRegion="polite" className="mb-item text-destructive">
                {problem}
              </Text>
            ) : null}

            {step === "reject" ? (
              <>
                <Text className="mb-stack font-body-medium">Why are you rejecting it?</Text>
                <Input
                  accessibilityLabel="Reason for rejecting"
                  autoFocus
                  multiline
                  maxLength={500}
                  placeholder="The requester is sent this reason"
                  placeholderTextColor={colors.mutedForeground}
                  value={reason}
                  onChangeText={(value) => {
                    setReason(value);
                    setProblem(null);
                  }}
                  className="min-h-[88px]"
                  style={{ textAlignVertical: "top" }}
                />
                <View className="mt-item flex-row gap-item">
                  <Button
                    variant="ghost"
                    className="min-h-[48px] flex-1"
                    disabled={busy !== null}
                    onPress={() => {
                      setStep("view");
                      setProblem(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reject request"
                    disabled={busy !== null}
                    onPress={() => void decide("reject")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-destructive px-4 active:opacity-80"
                  >
                    {busy === "reject" ? (
                      <ActivityIndicator color={colors.destructiveForeground} />
                    ) : (
                      <Text className="font-body-semibold text-destructive-foreground">Reject request</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : step === "pay" && item.pay ? (
              <>
                <Text className="mb-stack font-body-medium">
                  Pay {item.pay.recipient}
                  {provider !== "cash" && item.pay.phone ? ` on ${item.pay.phone}` : ""}
                </Text>
                <Choice label="How to pay" value={provider} onChange={(value) => { setProvider(value); setProblem(null); }} options={PROVIDERS} />
                {item.pay.needsRef ? (
                  <Input
                    accessibilityLabel="Reference on the paper request"
                    placeholder="Reference printed on the paper request"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    value={paperRef}
                    onChangeText={(value) => {
                      setPaperRef(value);
                      setProblem(null);
                    }}
                    className="mt-item"
                  />
                ) : null}
                <Text variant="caption" className="mt-item">
                  {provider === "cash"
                    ? "This records the request as paid in cash and texts the recipient. Hand over the cash yourself."
                    : "The money is sent as soon as you confirm. This cannot be undone."}
                </Text>
                <View className="mt-item flex-row gap-item">
                  <Button
                    variant="ghost"
                    className="min-h-[48px] flex-1"
                    disabled={busy !== null}
                    onPress={() => {
                      setStep("view");
                      setProblem(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.amount !== null ? `Pay ${ugx(item.amount)}` : "Pay"}
                    disabled={busy !== null}
                    onPress={() => void decide("approve")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Text className="font-body-semibold text-primary-foreground">{item.amount !== null ? `Pay ${ugx(item.amount)}` : "Pay"}</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : step === "confirmLoan" && item.loan ? (
              <>
                <Text className="mb-item">
                  {ugx(item.loan.receives)} goes into {item.loan.borrower}'s wallet as soon as you approve, and the repayments are set. This
                  cannot be undone.
                </Text>
                <View className="flex-row gap-item">
                  <Button variant="ghost" className="min-h-[48px] flex-1" disabled={busy !== null} onPress={() => setStep("view")}>
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Approve and pay ${ugx(item.loan.receives)}`}
                    disabled={busy !== null}
                    onPress={() => void decide("approve")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Text className="font-body-semibold text-primary-foreground">Approve and pay {ugx(item.loan.receives)}</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : step === "confirmNotice" && item.confirm ? (
              <>
                <Text className="mb-item">{item.confirm}</Text>
                <View className="flex-row gap-item">
                  <Button variant="ghost" className="min-h-[48px] flex-1" disabled={busy !== null} onPress={() => setStep("view")}>
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Yes, ${item.approveLabel.toLowerCase()}`}
                    disabled={busy !== null}
                    onPress={() => void decide("approve")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Text className="text-center font-body-semibold text-primary-foreground">Yes, approve</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : step === "confirmApprove" ? (
              <>
                <Text className="mb-item">Approving removes this record for good. This cannot be undone.</Text>
                <View className="flex-row gap-item">
                  <Button
                    variant="ghost"
                    className="min-h-[48px] flex-1"
                    disabled={busy !== null}
                    onPress={() => setStep("view")}
                  >
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Approve deletion"
                    disabled={busy !== null}
                    onPress={() => void decide("approve")}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-destructive px-4 active:opacity-80"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.destructiveForeground} />
                    ) : (
                      <Text className="font-body-semibold text-destructive-foreground">Approve deletion</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : (
              <View className="flex-row gap-item">
                {item.canReject ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reject"
                    disabled={busy !== null}
                    onPress={() => {
                      setProblem(null);
                      setStep("reject");
                    }}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-destructive/10 px-4 active:bg-destructive/20"
                  >
                    <Text className="font-body-semibold text-destructive">Reject</Text>
                  </Pressable>
                ) : null}
                {item.canApprove ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.approveLabel}
                    disabled={busy !== null}
                    onPress={() => {
                      setProblem(null);
                      if (item.pay) setStep("pay");
                      else if (item.loan) setStep("confirmLoan");
                      else if (item.approveIsPermanent) setStep("confirmApprove");
                      else if (item.confirm) setStep("confirmNotice");
                      else void decide("approve");
                    }}
                    className="min-h-[48px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy === "approve" ? (
                      <ActivityIndicator color={colors.primaryForeground} />
                    ) : (
                      <Text className="font-body-semibold text-primary-foreground">{item.approveLabel}</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
