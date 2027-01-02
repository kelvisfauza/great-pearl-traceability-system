import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import {
  ApiError,
  getMyWithdrawalDesk,
  requestMyWithdrawal,
  sendMyWithdrawalCode,
  type GetMyWithdrawalDeskOutput,
} from "@/lib/api.gen";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { parseShillings } from "@/lib/money-form";
import { confirmOnPhone, phoneCanConfirm, quickSignInOwner } from "@/lib/quick-signin";
import { approvalAsksFingerprint, QUICK_NAME } from "@/lib/quick-signin-rules";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";
import { closeVault, touchVault, vaultIsOpen } from "@/lib/vault-lock";

type Desk = GetMyWithdrawalDeskOutput;
type Quote = NonNullable<Desk["quote"]>;
type Step = "amount" | "code" | "done";
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };

export default function VaultWithdrawScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [step, setStep] = useState<Step>("amount");
  const [amountText, setAmountText] = useState("");
  const [phone, setPhone] = useState("");
  const [quote, setQuote] = useState<{ amount: number; quote: Quote } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const asked = useRef(0);
  const ready = phase.kind === "ready";
  const me = phase.kind === "ready" ? phase.staff.email : "";
  const amount = parseShillings(amountText);
  // With fingerprint or face sign-in on for this person on this phone, it confirms the withdrawal and no code is sent.
  const [byPhone, setByPhone] = useState(false);
  useEffect(() => {
    if (!me) return;
    let live = true;
    void quickSignInOwner().then((owner) => live && setByPhone(approvalAsksFingerprint(owner, me, phoneCanConfirm())));
    return () => {
      live = false;
    };
  }, [me]);

  // A vault that is no longer open, or an account that may no longer use the app, goes back to the PIN step.
  const refusedOrMessage = useCallback(
    (error: unknown, what: string): string | null => {
      if (error instanceof ApiError && error.status === 401) {
        void recheckSession();
        return null;
      }
      if (error instanceof ApiError && error.status === 403) {
        closeVault();
        router.replace("/vault");
        return null;
      }
      return error instanceof BackendUnavailableError
        ? "Withdrawals are not available here."
        : `We could not ${what}. Check your connection and try again.`;
    },
    [recheckSession, router],
  );

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const desk = await getMyWithdrawalDesk({});
      setState({ kind: "ready", desk });
      setPhone((current) => current || desk.phone || "");
    } catch (error) {
      const message = refusedOrMessage(error, "load your withdrawal details");
      if (message) setState({ kind: "error", message });
    }
  }, [refusedOrMessage]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  // The service charge for the amount typed, asked a moment after typing stops.
  useEffect(() => {
    if (!ready || step !== "amount" || amount === null) return;
    const mine = ++asked.current;
    const timer = setTimeout(() => {
      getMyWithdrawalDesk({ amount })
        .then((desk) => {
          if (mine === asked.current && desk.quote) setQuote({ amount, quote: desk.quote });
        })
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [amount, ready, step]);

  // The vault closes by itself after five minutes without a touch, also on this screen.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!vaultIsOpen(me)) router.replace("/vault");
    }, 5000);
    return () => clearInterval(timer);
  }, [me, router]);

  if (!ready) return <Redirect href="/" />;
  if (!vaultIsOpen(me) && step !== "done") return <Redirect href="/vault" />;

  const desk = state.kind === "ready" ? state.desk : null;
  const shown = quote && quote.amount === amount ? quote.quote : null;

  const sendCode = async () => {
    if (busy || !desk) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (!phone.trim()) return setProblem("Enter the mobile money number to pay.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await sendMyWithdrawalCode({ amount, phone: phone.trim() });
      if (!answer.ok) return setProblem(answer.message);
      setQuote({ amount, quote: { charge: answer.charge, total: answer.total, problem: null } });
      setNotice(answer.message);
      setCode("");
      setStep("code");
    } catch (error) {
      setProblem(refusedOrMessage(error, "send your withdrawal code"));
    } finally {
      setBusy(false);
    }
  };

  // Confirmed with the phone's own fingerprint or face: the request is saved without a code.
  const confirmByPhone = async () => {
    if (busy || !desk) return;
    if (amount === null) return setProblem("Enter the amount in whole shillings.");
    if (!phone.trim()) return setProblem("Enter the mobile money number to pay.");
    setBusy(true);
    setProblem(null);
    try {
      const confirmed = await confirmOnPhone(me, `Confirm your withdrawal of ${ugx(amount)}`);
      if (confirmed === "cancelled") return setProblem(`Confirm with your ${QUICK_NAME}, or use a code instead.`);
      if (confirmed === "off") {
        // The phone's fingerprints changed or it was turned off: fall back to the code.
        setByPhone(false);
        return setProblem(`This phone can no longer confirm with your ${QUICK_NAME}. Use a code instead.`);
      }
      const answer = await requestMyWithdrawal({ amount, phone: phone.trim(), confirmedOnPhone: true });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
      setStep("done");
    } catch (error) {
      const message = refusedOrMessage(error, "tell whether your request was saved");
      setProblem(message && `${message} Look at your requests on the home screen before trying again, so it is not sent twice.`);
    } finally {
      setBusy(false);
    }
  };

  // The first code goes to WhatsApp; asked again, a new one goes by text and email.
  const sendAgain = async () => {
    if (busy || amount === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await sendMyWithdrawalCode({ amount, phone: phone.trim(), again: true });
      if (!answer.ok) return setProblem(answer.message);
      setNotice(answer.message);
      setCode("");
    } catch (error) {
      setProblem(refusedOrMessage(error, "send a new code"));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (busy || amount === null) return;
    if (code.length !== 5) return setProblem("Enter the 5-digit code we sent you.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await requestMyWithdrawal({ amount, phone: phone.trim(), code });
      if (!answer.ok) {
        setProblem(answer.message);
        // A spent code cannot be tried again: go back so a new one can be requested.
        if (answer.codeUsed) {
          setCode("");
          setNotice(null);
          setStep("amount");
        }
        return;
      }
      success();
      setDone(answer.message);
      setStep("done");
    } catch (error) {
      const message = refusedOrMessage(error, "tell whether your request was saved");
      setProblem(message && `${message} Look at your requests on the home screen before trying again, so it is not sent twice.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={() => touchVault(me)}>
        <Stack.Screen options={{ headerShown: true, title: "Withdraw", headerBackTitle: "Vault" }} />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: (step === "done" ? insets.bottom : 0) + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
        >
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading withdrawal details" className="gap-stack">
              <View className="min-h-[96px] rounded-card bg-muted" />
              <View className="min-h-[52px] rounded-card bg-muted" />
              <View className="min-h-[52px] rounded-card bg-muted" />
            </View>
          ) : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button className="mt-item" onPress={() => void load()}>
                Try again
              </Button>
            </View>
          ) : null}

          {desk && step !== "done" ? (
            <View className="mb-group">
              <Text variant="caption">Available to withdraw</Text>
              <Text
                accessibilityLabel={`Available to withdraw ${ugx(desk.available)}`}
                className="mt-inline font-display text-foreground"
                style={{ fontSize: 36, lineHeight: 44 }}
              >
                {ugx(desk.available)}
              </Text>
              <Text variant="caption" className="mt-inline">
                The service charge comes out of this too.
              </Text>
              {desk.lockedNote ? (
                <Text variant="caption" className="mt-stack">
                  {desk.lockedNote}
                </Text>
              ) : null}
            </View>
          ) : null}

          {desk?.closed && step === "amount" ? (
            <View accessibilityRole="alert" className="rounded-card bg-destructive/10 p-inset">
              <Text className="font-body-semibold text-destructive">Withdrawals are not open to you now</Text>
              <Text className="mt-inline text-destructive">{desk.closed}</Text>
            </View>
          ) : null}

          {desk && !desk.closed && step === "amount" ? (
            <View className="gap-item">
              <View>
                <Text className="mb-stack font-body-medium">Amount</Text>
                <Input
                  accessibilityLabel="Amount"
                  placeholder={`From ${ugx(desk.minimum)}`}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
              </View>
              <View>
                <Text className="mb-stack font-body-medium">Mobile money number</Text>
                <Input
                  accessibilityLabel="Mobile money number"
                  placeholder="07XXXXXXXX"
                  keyboardType="phone-pad"
                  inputMode="tel"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  value={phone}
                  onChangeText={(text) => {
                    setPhone(text);
                    setProblem(null);
                  }}
                />
              </View>
              {shown ? <Charges amount={amount ?? 0} quote={shown} /> : null}
              {shown?.problem ? (
                <Text accessibilityRole="alert" className="text-destructive">
                  {shown.problem}
                </Text>
              ) : null}
              {byPhone ? (
                <Button variant="ghost" className="min-h-[44px] self-start" disabled={busy || amount === null || Boolean(shown?.problem)} onPress={() => void sendCode()}>
                  Use a code instead
                </Button>
              ) : null}
              <Text variant="caption">
                {byPhone
                  ? `You confirm with the ${QUICK_NAME} registered on this phone, so no code is needed.`
                  : "We send a 5-digit code to your WhatsApp to confirm it is you. If it does not arrive, you can ask for a new one by text and email."}{" "}
                Every withdrawal is approved by Admin, then Finance releases the
                payment. Cash and bank withdrawals are requested on the website.
              </Text>
            </View>
          ) : null}

          {desk && step === "code" && amount !== null ? (
            <View className="gap-item">
              {notice ? (
                <View className="rounded-card bg-primary/10 p-inset">
                  <Text>{notice}</Text>
                </View>
              ) : null}
              {shown ? <Charges amount={amount} quote={shown} /> : null}
              <Text variant="caption">Paid to {phone.trim()} by mobile money.</Text>
              <View>
                <Text className="mb-stack font-body-medium">Withdrawal code</Text>
                <Input
                  accessibilityLabel="Withdrawal code"
                  placeholder="5 digits"
                  keyboardType="number-pad"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={5}
                  value={code}
                  onChangeText={(text) => {
                    setCode(text.replace(/\D/g, "").slice(0, 5));
                    setProblem(null);
                  }}
                  className={`min-h-[52px] text-center text-xl ${code ? "tracking-[6px]" : ""}`}
                />
              </View>
              <Button variant="tinted" className="min-h-[48px]" disabled={busy} onPress={() => void sendAgain()}>
                Send a new code by text and email
              </Button>
              <Text variant="caption">
                Use this if the code has not arrived. A new code replaces the old one, and you can ask again after 30 seconds.
              </Text>
              <Button
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setProblem(null);
                  setNotice(null);
                  setStep("amount");
                }}
              >
                Change the amount or number
              </Button>
            </View>
          ) : null}

          {step === "done" ? (
            <View className="gap-item">
              <Text accessibilityRole="header" variant="title">
                Withdrawal request received
              </Text>
              <View className="rounded-card bg-card p-inset">
                <Text>{done}</Text>
                <Text variant="caption" className="mt-stack">
                  Nothing has left your wallet yet. You can follow each approval stage until the money reaches you.
                </Text>
              </View>
              <Button className="min-h-[48px]" onPress={() => router.replace("/withdrawal-progress")}>
                Track this withdrawal
              </Button>
              <Button variant="tinted" className="min-h-[48px]" onPress={() => (router.canGoBack() ? router.back() : router.replace("/vault"))}>
                Back to my vault
              </Button>
            </View>
          ) : null}
        </ScrollView>
        {desk && !desk.closed && step === "amount" ? (
          <PinnedBar
            label={byPhone ? (amount === null ? `Confirm with ${QUICK_NAME}` : `Confirm ${ugx(amount)} with ${QUICK_NAME}`) : "Send my code"}
            busy={busy}
            disabled={amount === null || Boolean(shown?.problem)}
            problem={problem}
            onPress={() => void (byPhone ? confirmByPhone() : sendCode())}
          />
        ) : null}
        {desk && step === "code" ? (
          <PinnedBar
            label={amount === null ? "Confirm withdrawal" : `Request ${ugx(amount)}`}
            busy={busy}
            disabled={code.length !== 5}
            problem={problem}
            onPress={() => void confirm()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function Charges({ amount, quote }: { amount: number; quote: Quote }) {
  const lines: [string, number][] = [
    ["You receive", amount],
    ["Service charge", quote.charge],
    ["Total from your wallet", quote.total],
  ];
  return (
    <View className="rounded-card bg-card px-inset">
      {lines.map(([label, value], index) => (
        <View
          key={label}
          className={`min-h-[44px] flex-row items-center gap-item py-stack ${index === 0 ? "" : "border-t-hairline border-border"}`}
        >
          <Text className={`flex-1 ${index === 2 ? "font-body-semibold" : ""}`}>{label}</Text>
          <Text className={index === 2 ? "font-body-semibold" : "font-body-medium"} style={{ fontVariant: ["tabular-nums"] }}>
            {ugx(value)}
          </Text>
        </View>
      ))}
    </View>
  );
}
