import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useStaffSession, type Staff } from "@/lib/staff-session";
import { useThemeColors } from "@/lib/theme";

export function CodeForm({ staff, sentToPhone }: { staff: Staff; sentToPhone: boolean | null }) {
  const { submitCode, resendCode, signOut } = useStaffSession();
  const colors = useThemeColors();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(value: string) {
    if (busy || value.length < 4) return;
    setError(null);
    setBusy(true);
    const problem = await submitCode(value).catch(() => "The code could not be checked. Please try again.");
    setBusy(false);
    if (problem) {
      setError(problem);
      setCode("");
    }
  }

  function change(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    setCode(digits);
    if (digits.length === 4) void submit(digits);
  }

  async function resend() {
    if (resending) return;
    setError(null);
    setResending(true);
    const problem = await resendCode().catch(() => "The code could not be sent. Please try again.");
    setResending(false);
    if (problem) setError(problem);
  }

  const where =
    sentToPhone === null
      ? "We could not send your code. Tap Send a new code to try again."
      : sentToPhone
        ? "We sent a 4-digit code by text message to the phone number on your staff record."
        : `We sent a 4-digit code to ${staff.email}.`;

  return (
    <AuthShell>
      <Text variant="title">Enter your code</Text>
      <Text variant="caption" className="mt-inline">
        {where} It is valid for 10 minutes.
      </Text>
      <Text variant="caption" className="mt-stack">
        This phone is new for your account. It also waits for approval — use the link in your email, or ask an
        administrator.
      </Text>

      {error ? (
        <View accessibilityLiveRegion="polite" className="mt-inset rounded-control bg-destructive/10 p-item">
          <Text className="text-[15px] leading-[21px] text-destructive">{error}</Text>
        </View>
      ) : null}

      <Input
        className="mt-inset min-h-[56px] text-center font-body-semibold text-2xl"
        style={{ letterSpacing: 12 }}
        accessibilityLabel="Verification code"
        value={code}
        onChangeText={change}
        placeholder="••••"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={4}
        autoFocus
        editable={!busy}
      />

      <View className="mt-margin">
        {busy ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Checking your code"
            className="min-h-[48px] items-center justify-center rounded-control bg-primary/80"
          >
            <ActivityIndicator color={colors.primaryForeground} />
          </View>
        ) : (
          <Button className="min-h-[48px]" onPress={() => submit(code)}>
            Verify
          </Button>
        )}
      </View>

      <View className="mt-stack gap-inline">
        <Button variant="tinted" onPress={resend} disabled={resending || busy}>
          {resending ? "Sending…" : "Send a new code"}
        </Button>
        <Button variant="ghost" onPress={() => void signOut()} disabled={busy}>
          Cancel and sign out
        </Button>
      </View>
    </AuthShell>
  );
}
