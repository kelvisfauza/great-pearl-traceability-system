import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  getMyVault,
  getMyWallet,
  openMyVault,
  recoverMyVaultPin,
  sendMyVaultResetCode,
  setMyVaultPin,
  showMyWallet,
  type GetMyVaultOutput,
  type ShowMyWalletOutput,
} from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";
import {
  closeVault,
  isLockedOut,
  markVaultOpen,
  pinDigits,
  pinEntryProblem,
  touchVault,
  vaultIsOpen,
} from "@/lib/vault-lock";

// The steps of the website's vault gate. Nothing inside the vault is drawn until the PIN step has passed.
type Mode = "loading" | "failed" | "setup" | "unlock" | "confirmFee" | "revealed" | "change" | "reset" | "open";
type WalletState =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "shown"; data: ShowMyWalletOutput };

function PinField({
  label,
  value,
  onChange,
  onFilled,
  disabled,
  code = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFilled?: (value: string) => void;
  disabled?: boolean;
  code?: boolean;
}) {
  return (
    <View>
      <Text variant="caption" className="mb-inline">
        {label}
      </Text>
      <Input
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => {
          const digits = pinDigits(text);
          onChange(digits);
          if (digits.length === 6 && digits !== value) onFilled?.(digits);
        }}
        editable={!disabled}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={6}
        secureTextEntry={!code}
        autoComplete={code ? "one-time-code" : "off"}
        textContentType={code ? "oneTimeCode" : "none"}
        autoCorrect={false}
        placeholder="6 digits"
        // The spacing is for the digits only; the hint keeps its normal lettering.
        className={`min-h-[52px] text-center text-xl ${value ? "tracking-[6px]" : ""} ${disabled ? "opacity-50" : ""}`}
      />
    </View>
  );
}

export default function VaultScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("loading");
  const [info, setInfo] = useState<GetMyVaultOutput | null>(null);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [revealedPin, setRevealedPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wallet, setWallet] = useState<WalletState>({ kind: "hidden" });
  const [, setTick] = useState(0);
  const busyRef = useRef(false);
  const ready = phase.kind === "ready";
  const me = phase.kind === "ready" ? phase.staff.email : "";

  const clearEntry = useCallback(() => {
    setPin("");
    setConfirmPin("");
    setResetCode("");
  }, []);

  // What a failed request means for the person; a signed-out or disabled account goes back through sign-in.
  const failure = useCallback(
    (error: unknown, what: string): string | null => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        closeVault();
        void recheckSession();
        return null;
      }
      return error instanceof BackendUnavailableError
        ? "Your vault is not available here."
        : `We could not ${what}. Check your connection and try again.`;
    },
    [recheckSession],
  );

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setMode("loading");
      try {
        const next = await getMyVault();
        setInfo(next);
        // The phone's own note is never enough: the server must also have seen the right PIN recently.
        setMode(next.serverUnlocked && vaultIsOpen(me) ? "open" : next.hasPin ? "unlock" : "setup");
      } catch (error) {
        const message = failure(error, "check your vault");
        if (message) {
          setProblem(message);
          setMode("failed");
        }
      }
    },
    [failure, me],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  const lock = useCallback(() => {
    closeVault();
    setWallet({ kind: "hidden" });
    setRevealedPin("");
    clearEntry();
    setProblem(null);
    setNotice(null);
    setMode((current) => (current === "open" ? "unlock" : current));
  }, [clearEntry]);

  // Closes by itself after five minutes without a touch, also when the app comes back from the background.
  useEffect(() => {
    if (mode !== "open") return;
    const check = () => {
      if (!vaultIsOpen(me)) lock();
    };
    const timer = setInterval(check, 5000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [lock, me, mode]);

  // While wrong tries keep the vault shut, look again when the wait ends so the PIN box comes back.
  const lockedUntil = info?.lockedUntil ?? null;
  useEffect(() => {
    if (!lockedUntil || !isLockedOut(lockedUntil)) return;
    const wait = new Date(lockedUntil).getTime() - Date.now() + 500;
    const timer = setTimeout(() => setTick((n) => n + 1), Math.min(wait, 20 * 60 * 1000));
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  const run = useCallback(async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const unlock = useCallback(
    (code: string) =>
      run(async () => {
        if (code.length !== 6) return;
        try {
          const answer = await openMyVault({ pin: code });
          setPin("");
          if (!answer.ok) {
            // A lock shows its own notice with the time it ends, so the same words are not said twice.
            if (answer.lockedUntil) setInfo((current) => current && { ...current, lockedUntil: answer.lockedUntil });
            else setProblem(answer.message);
            return;
          }
          markVaultOpen(me);
          setRevealedPin("");
          setNotice(null);
          await load(true);
        } catch (error) {
          setProblem(failure(error, "check that PIN"));
        }
      }),
    [failure, load, me, run],
  );

  const savePin = useCallback(
    () =>
      run(async () => {
        const entry = pinEntryProblem(pin, confirmPin);
        if (entry) return setProblem(entry);
        if (mode === "reset" && resetCode.length !== 6) return setProblem("Enter the 6-digit reset code we sent you.");
        try {
          const answer = await setMyVaultPin({
            pin,
            ...(mode === "reset" ? { resetCode } : mode === "change" ? { currentPin: revealedPin } : {}),
          });
          if (!answer.ok) return setProblem(answer.message);
          clearEntry();
          setRevealedPin("");
          setNotice(null);
          markVaultOpen(me);
          toast.show({ message: answer.message, duration: 6000 });
          await load(true);
        } catch (error) {
          setProblem(failure(error, "save that PIN"));
        }
      }),
    [clearEntry, confirmPin, failure, load, me, mode, pin, resetCode, revealedPin, run, toast],
  );

  const recover = useCallback(
    () =>
      run(async () => {
        try {
          const answer = await recoverMyVaultPin();
          if (!answer.ok || !answer.pin) return setProblem(answer.message);
          setRevealedPin(answer.pin);
          setNotice(answer.message);
          setMode("revealed");
        } catch (error) {
          const message = failure(error, "recover your PIN");
          setProblem(message && `${message} Check your texts and email first: if a PIN arrived, the fee was taken and you should not try again.`);
        }
      }),
    [failure, run],
  );

  const requestCode = useCallback(
    () =>
      run(async () => {
        try {
          const answer = await sendMyVaultResetCode();
          if (!answer.ok) return setProblem(answer.message);
          clearEntry();
          setNotice(answer.message);
          setMode("reset");
        } catch (error) {
          setProblem(failure(error, "send a reset code"));
        }
      }),
    [clearEntry, failure, run],
  );

  const showWallet = useCallback(async () => {
    setWallet({ kind: "loading" });
    try {
      const data = await showMyWallet();
      setWallet({ kind: "shown", data });
      void load(true);
    } catch (error) {
      const message = failure(error, "load your wallet");
      if (message) setWallet({ kind: "error", message });
    }
  }, [failure, load]);

  // Coming back from a deposit or a withdrawal: a balance that is showing is read again, without another
  // balance check. A vault that closed meanwhile goes back to the PIN step.
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!visited.current) {
        visited.current = true;
        return;
      }
      if (!vaultIsOpen(me)) return lock();
      const current = walletRef.current;
      if (current.kind !== "shown") return;
      getMyWallet()
        .then((data) => setWallet({ kind: "shown", data: { ...data, feeCharged: current.data.feeCharged } }))
        .catch(() => undefined);
    }, [lock, me]),
  );

  const openSite = useCallback((link: string) => {
    void WebBrowser.openBrowserAsync(link, { toolbarColor: brand.emerald, controlsColor: brand.gold }).catch(() => undefined);
  }, []);

  if (!ready) return <Redirect href="/" />;

  const lockedOut = isLockedOut(lockedUntil);
  const nextFee = info?.balanceCheck.nextFee ?? null;
  const title =
    mode === "setup"
      ? "Create your vault PIN"
      : mode === "confirmFee"
        ? "Recover your vault PIN"
        : mode === "revealed"
          ? "PIN recovered"
          : mode === "change"
            ? "Choose a new PIN"
            : mode === "reset"
              ? "Set a new vault PIN"
              : "Money vault";
  const explanation =
    mode === "setup"
      ? "Choose a 6-digit PIN. You will need it every time you open your money vault."
      : mode === "reset"
        ? "Enter the code we sent to your phone and email, then choose a new PIN."
        : mode === "change"
          ? "Choose the 6-digit PIN you want to use from now on."
          : mode === "unlock"
            ? "Enter your 6-digit PIN to open your wallet, loans, advances and savings."
            : null;

  const messages = (
    <>
      {problem ? (
        <View accessibilityRole="alert" className="rounded-card bg-destructive/10 p-inset">
          <Text className="text-destructive">{problem}</Text>
        </View>
      ) : null}
      {notice ? (
        <View className="rounded-card bg-primary/10 p-inset">
          <Text>{notice}</Text>
        </View>
      ) : null}
    </>
  );

  const gate = (
    <View className="gap-item">
      <View className="items-center">
        <View className="min-h-[56px] min-w-[56px] items-center justify-center rounded-card bg-primary/10">
          <SymbolView {...symbolProps(mode === "setup" ? "shield" : "lock")} size={28} tintColor={colors.primary} />
        </View>
        <Text accessibilityRole="header" variant="title" className="mt-item text-center">
          {title}
        </Text>
        {explanation ? (
          <Text variant="caption" className="mt-inline text-center">
            {explanation}
          </Text>
        ) : null}
      </View>

      {messages}

      {mode === "unlock" && lockedOut && lockedUntil ? (
        <View accessibilityRole="alert" className="rounded-card bg-destructive/10 p-inset">
          <Text className="text-destructive">Too many wrong tries. Try again after {ugandaTime(lockedUntil)}.</Text>
        </View>
      ) : null}

      {mode === "unlock" ? (
        <>
          <PinField label="Vault PIN" value={pin} onChange={setPin} onFilled={(code) => void unlock(code)} disabled={busy || lockedOut} />
          <Button
            className={`min-h-[48px] ${busy || lockedOut || pin.length !== 6 ? "opacity-50" : ""}`}
            disabled={busy || lockedOut || pin.length !== 6}
            onPress={() => void unlock(pin)}
          >
            {busy ? "Checking…" : "Open vault"}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onPress={() => {
              setProblem(null);
              setMode("confirmFee");
            }}
          >
            Forgot your PIN?
          </Button>
        </>
      ) : null}

      {mode === "confirmFee" ? (
        <>
          <View className="rounded-card bg-card p-inset">
            <Text>
              Recovering a forgotten vault PIN costs UGX 1,000, taken from your wallet. If your wallet does not have enough,
              recovery still works as an overdraft: UGX 1,000 plus a UGX 500 access fee, and your wallet goes negative until
              your next deposits repay it.
            </Text>
            <Text variant="caption" className="mt-stack">
              Your new PIN is shown here and sent to your phone and email.
            </Text>
          </View>
          <Button className="min-h-[48px]" disabled={busy} onPress={() => void recover()}>
            {busy ? "Working…" : "Pay UGX 1,000 and show my PIN"}
          </Button>
          <Button variant="tinted" className="min-h-[48px]" disabled={busy} onPress={() => void requestCode()}>
            Send me a free reset code instead
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onPress={() => {
              setProblem(null);
              setMode("unlock");
            }}
          >
            Cancel
          </Button>
        </>
      ) : null}

      {mode === "revealed" ? (
        <>
          <View className="items-center rounded-card bg-card p-inset">
            <Text variant="caption">Your vault PIN</Text>
            <Text
              accessibilityLabel={`Your vault PIN is ${revealedPin.split("").join(" ")}`}
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 40, lineHeight: 48, letterSpacing: 8, fontVariant: ["tabular-nums"] }}
            >
              {revealedPin}
            </Text>
            <Text variant="caption" className="mt-inline text-center">
              Also sent by text and email. Keep it private.
            </Text>
          </View>
          <Button className="min-h-[48px]" disabled={busy} onPress={() => void unlock(revealedPin)}>
            {busy ? "Opening…" : "Continue to my vault"}
          </Button>
          <Button
            variant="tinted"
            className={`min-h-[48px] ${busy ? "opacity-50" : ""}`}
            disabled={busy}
            onPress={() => {
              clearEntry();
              setProblem(null);
              setMode("change");
            }}
          >
            Change PIN
          </Button>
        </>
      ) : null}

      {mode === "setup" || mode === "reset" || mode === "change" ? (
        <>
          {mode === "reset" ? (
            <PinField label="Reset code from your phone or email" value={resetCode} onChange={setResetCode} disabled={busy} code />
          ) : null}
          <PinField label="New 6-digit PIN" value={pin} onChange={setPin} disabled={busy} />
          <PinField label="Confirm PIN" value={confirmPin} onChange={setConfirmPin} disabled={busy} />
          <Button
            className={`min-h-[48px] ${busy || pin.length !== 6 || confirmPin.length !== 6 || (mode === "reset" && resetCode.length !== 6) ? "opacity-50" : ""}`}
            disabled={busy || pin.length !== 6 || confirmPin.length !== 6 || (mode === "reset" && resetCode.length !== 6)}
            onPress={() => void savePin()}
          >
            {busy ? "Saving…" : "Save PIN and open vault"}
          </Button>
          {mode === "reset" ? (
            <Button
              variant="ghost"
              disabled={busy}
              onPress={() => {
                clearEntry();
                setProblem(null);
                setNotice(null);
                setMode("unlock");
              }}
            >
              Back to PIN entry
            </Button>
          ) : null}
          <Text variant="caption" className="text-center">
            Never share this PIN. It is not your sign-in password.
          </Text>
        </>
      ) : null}
    </View>
  );

  const shortcuts = info
    ? [
        { label: "Download statement", detail: "All your transactions as a PDF, UGX 500 per page", href: "/vault-statement" as const },
        { label: "My withdrawals", detail: "See which approval stage each request has reached", href: "/withdrawal-progress" as const },
        { label: "Invest & Earn", detail: "Grow your money, see it and take it out", href: "/vault-invest" as const },
        { label: "Loans", detail: "See what you owe and your installments", href: "/vault-loans" as const },
        { label: "Salary advance", detail: "Request an advance or repay it", href: "/vault-advance" as const },
        { label: "Overdraft", detail: "Turn it on and see what you owe", href: "/vault-overdraft" as const },
      ]
    : [];

  const inside = (
    <View>
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text accessibilityRole="header" variant="subtitle">
            Your money vault is open
          </Text>
          <Text variant="caption" className="mt-inline">
            It closes on its own after 5 minutes without activity.
          </Text>
        </View>
        <Button variant="tinted" onPress={lock}>
          Close vault
        </Button>
      </View>

      <View className="mt-margin overflow-hidden rounded-hero border border-brand-gold/30 bg-brand-emerald p-margin">
        <Text className="text-sm text-brand-gold">Wallet balance</Text>
        {wallet.kind === "shown" ? (
          <>
            <Text
              accessibilityLabel={`Wallet balance ${ugx(wallet.data.balance)}`}
              className="mt-inline font-display text-brand-cream"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {ugx(wallet.data.balance)}
            </Text>
            <Text className="mt-stack text-sm text-brand-cream/80">Available {ugx(wallet.data.available)}</Text>
            {wallet.data.pendingWithdrawals > 0 ? (
              <Text className="mt-inline text-sm text-brand-cream/80">
                {ugx(wallet.data.pendingWithdrawals)} held for withdrawals
              </Text>
            ) : null}
            {wallet.data.feeCharged > 0 ? (
              <Text className="mt-inline text-sm text-brand-cream/80">
                A balance-check fee of {ugx(wallet.data.feeCharged)} was taken for this look.
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setWallet({ kind: "hidden" })}
              className="mt-item min-h-[44px] items-center justify-center self-start rounded-control bg-brand-cream/10 px-4 active:bg-brand-cream/20"
            >
              <Text className="font-body-medium text-brand-cream">Hide balance</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text
              accessibilityLabel="Balance hidden"
              className="mt-inline font-display text-brand-cream"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              UGX ••••••
            </Text>
            <Text className="mt-stack text-sm text-brand-cream/80">
              {wallet.kind === "error"
                ? wallet.message
                : nextFee === null
                  ? "Your balance stays hidden until you ask to see it."
                  : nextFee > 0
                    ? `You have already looked today. This look costs ${ugx(nextFee)} from your wallet.`
                    : "Looking at your balance is free."}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show balance"
              disabled={wallet.kind === "loading"}
              onPress={() => void showWallet()}
              className="mt-item min-h-[48px] items-center justify-center rounded-control bg-brand-gold px-4 active:bg-brand-gold/85"
            >
              {wallet.kind === "loading" ? (
                <ActivityIndicator color={brand.deep} />
              ) : (
                <Text className="font-body-semibold text-brand-deep">
                  {nextFee !== null && nextFee > 0 ? `Show balance · ${ugx(nextFee)}` : "Show balance"}
                </Text>
              )}
            </Pressable>
          </>
        )}
      </View>

      <View className="mt-item flex-row gap-stack">
        <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => router.push("/vault-deposit")}>
          Deposit
        </Button>
        <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => router.push("/vault-send")}>
          Send
        </Button>
        <Button className="min-h-[48px] flex-1" onPress={() => router.push("/vault-withdraw")}>
          Withdraw
        </Button>
      </View>

      {wallet.kind === "shown" ? (
        <>
          <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
            Last 3 transactions
          </Text>
          <View className="rounded-card bg-card px-inset">
            {wallet.data.transactions.length === 0 ? (
              <Text variant="caption" className="py-inset">
                Nothing has moved in your wallet yet.
              </Text>
            ) : (
              wallet.data.transactions.map((entry, index) => (
                <View
                  key={entry.id}
                  className={`min-h-[56px] flex-row items-center gap-item py-stack ${index > 0 ? "border-t-hairline border-border" : ""}`}
                >
                  <View className="flex-1">
                    <Text numberOfLines={2}>{entry.title}</Text>
                    <Text variant="caption">{ugandaTime(entry.createdAt)}</Text>
                  </View>
                  <Text className="font-body-semibold">
                    {entry.amount > 0 ? "+" : ""}
                    {ugx(entry.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}

      <Text accessibilityRole="header" className="mb-stack mt-group font-body-semibold text-lg">
        Money services
      </Text>
      <View>
        {shortcuts.map((shortcut, index) => (
          <Pressable
            key={shortcut.label}
            accessibilityRole="button"
            accessibilityLabel={shortcut.label}
            onPress={() => router.push(shortcut.href)}
            className={`min-h-[64px] flex-row items-center gap-item bg-card px-inset py-item active:bg-secondary ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${index === shortcuts.length - 1 ? "rounded-b-card" : ""}`}
          >
            <View className="flex-1">
              <Text className="font-body-medium">{shortcut.label}</Text>
              <Text variant="caption" className="mt-inline">
                {shortcut.detail}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
          </Pressable>
        ))}
      </View>

      <Text variant="caption" className="mt-group">
        Asking for a loan or repaying one, cash and bank withdrawals and savings are on the website.
      </Text>
      {url ? (
        <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => openSite(url)}>
          Open My Vault on the website
        </Button>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background" onTouchStart={() => touchVault(me)}>
        <Stack.Screen options={{ headerShown: true, title: "My Vault", headerBackTitle: "Back" }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
        >
          {mode === "loading" ? (
            <View accessibilityLabel="Checking your vault" className="gap-stack">
              <View className="min-h-[120px] rounded-card bg-muted" />
              <View className="min-h-[52px] rounded-card bg-muted" />
              <View className="min-h-[48px] rounded-card bg-muted" />
            </View>
          ) : mode === "failed" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{problem ?? "We could not check your vault."}</Text>
              <Button
                className="mt-item"
                onPress={() => {
                  setProblem(null);
                  void load(false);
                }}
              >
                Try again
              </Button>
            </View>
          ) : mode === "open" ? (
            inside
          ) : (
            gate
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
