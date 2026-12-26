import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { finishPasswordReset, startPasswordReset } from "@/lib/api.gen";
import { useThemeColors } from "@/lib/theme";

const PASSWORD_MIN = 6;
type Step = "email" | "code" | "sent";

// Reset a forgotten password: a code to the saved phone proves who is asking, then an administrator approves.
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const unreachable = "We could not reach the system. Check your connection and try again.";

  async function sendCode() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setProblem("Enter the email you sign in with.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await startPasswordReset({ email: email.trim() });
      setNotice(answer.message);
      setStep("code");
    } catch {
      setProblem(unreachable);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (busy) return;
    if (code.trim().length < 4) return setProblem("Enter the code from the text.");
    if (password.length < PASSWORD_MIN) return setProblem(`Your new password needs at least ${PASSWORD_MIN} characters.`);
    if (password !== again) return setProblem("The two passwords do not match.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await finishPasswordReset({ email: email.trim(), code: code.trim(), password });
      if (!answer.ok) return setProblem(answer.message);
      setNotice(answer.message);
      setPassword("");
      setAgain("");
      setStep("sent");
    } catch {
      setProblem(unreachable);
    } finally {
      setBusy(false);
    }
  }

  const waiting = (label: string) => (
    <View accessibilityRole="progressbar" accessibilityLabel={label} className="min-h-[48px] items-center justify-center rounded-control bg-primary/80">
      <ActivityIndicator color={colors.primaryForeground} />
    </View>
  );

  return (
    <AuthShell>
      <Text variant="title">{step === "sent" ? "Waiting for approval" : "Reset your password"}</Text>
      {step === "email" ? (
        <Text variant="caption" className="mt-inline">
          We text a code to the phone number saved on your staff record. An administrator then approves your new password.
        </Text>
      ) : null}
      {notice && step !== "email" ? (
        <View accessibilityLiveRegion="polite" className="mt-inset rounded-control bg-primary/10 p-item">
          <Text className="text-[15px] leading-[21px]">{notice}</Text>
        </View>
      ) : null}
      {problem ? (
        <View accessibilityRole="alert" className="mt-inset rounded-control bg-destructive/10 p-item">
          <Text className="text-[15px] leading-[21px] text-destructive">{problem}</Text>
        </View>
      ) : null}

      {step === "email" ? (
        <>
          <Text className="mt-inset font-body-medium text-sm">Email</Text>
          <Input className="mt-inline" accessibilityLabel="Email" value={email} onChangeText={setEmail} placeholder="name@greatpearlcoffee.com" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" returnKeyType="go" editable={!busy} onSubmitEditing={() => void sendCode()} />
          <View className="mt-margin">
            {busy ? waiting("Sending the code") : (
              <Button className="min-h-[48px]" onPress={() => void sendCode()}>
                Text me a code
              </Button>
            )}
          </View>
        </>
      ) : null}

      {step === "code" ? (
        <>
          <Text className="mt-inset font-body-medium text-sm">Code from the text</Text>
          <Input className="mt-inline" accessibilityLabel="Code from the text" value={code} onChangeText={setCode} placeholder="6 digits" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={8} editable={!busy} />
          <Text className="mt-inset font-body-medium text-sm">New password</Text>
          <Input className="mt-inline" accessibilityLabel="New password" value={password} onChangeText={setPassword} placeholder={`At least ${PASSWORD_MIN} characters`} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" editable={!busy} />
          <Text className="mt-inset font-body-medium text-sm">New password again</Text>
          <Input className="mt-inline" accessibilityLabel="New password again" value={again} onChangeText={setAgain} placeholder="Type it again" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" editable={!busy} onSubmitEditing={() => void send()} />
          <View className="mt-margin gap-inline">
            {busy ? waiting("Sending your request") : (
              <Button className="min-h-[48px]" onPress={() => void send()}>
                Send for approval
              </Button>
            )}
            <Button variant="ghost" className="min-h-[48px]" disabled={busy} onPress={() => { setProblem(null); setNotice(null); setCode(""); setStep("email"); }}>
              I did not get a code
            </Button>
          </View>
        </>
      ) : null}

      <View className="mt-inset">
        <Button variant={step === "sent" ? "default" : "ghost"} className="min-h-[48px]" disabled={busy} onPress={() => router.back()}>
          Back to sign-in
        </Button>
      </View>
    </AuthShell>
  );
}
