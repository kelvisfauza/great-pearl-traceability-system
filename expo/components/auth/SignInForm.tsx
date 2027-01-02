import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, View, type TextInputInstance } from "react-native";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useStaffSession } from "@/lib/staff-session";
import { useThemeColors } from "@/lib/theme";

export function SignInForm({ notice }: { notice: string | null }) {
  const { signIn, quick } = useStaffSession();
  const colors = useThemeColors();
  const router = useRouter();
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = error ?? notice;

  async function submit() {
    if (busy) return;
    setError(null);
    setBusy(true);
    const problem = await signIn(email, password).catch(() => "Sign-in did not go through. Please try again.");
    setBusy(false);
    if (problem) setError(problem);
  }

  async function withFingerprint() {
    if (busy) return;
    setError(null);
    setBusy(true);
    const problem = await quick.signIn().catch(() => "Sign-in did not go through. Please try again.");
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <AuthShell>
      <Text variant="title">Staff sign-in</Text>
      <Text variant="caption" className="mt-inline">
        Use the same email and password as on the website.
      </Text>

      {message ? (
        <View accessibilityLiveRegion="polite" className="mt-inset rounded-control bg-destructive/10 p-item">
          <Text className="text-[15px] leading-[21px] text-destructive">{message}</Text>
        </View>
      ) : null}

      {quick.readyFor && !busy ? (
        <View className="mt-inset">
          <Button className="min-h-[48px]" onPress={() => void withFingerprint()}>
            Sign in with fingerprint or face
          </Button>
          <Text variant="caption" className="mt-inline">
            For {quick.readyFor}. Or use your password below.
          </Text>
        </View>
      ) : null}

      <Text className="mt-inset font-body-medium text-sm">Email</Text>
      <Input
        className="mt-inline"
        accessibilityLabel="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="name@greatpearlcoffee.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        editable={!busy}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <Text className="mt-inset font-body-medium text-sm">Password</Text>
      <View className="mt-inline flex-row items-center gap-stack">
        <Input
          ref={passwordRef}
          className="flex-1"
          accessibilityLabel="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          editable={!busy}
          onSubmitEditing={submit}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showPassword ? "Hide password" : "Show password"}
          onPress={() => setShowPassword((shown) => !shown)}
          className="min-h-[44px] min-w-[56px] items-center justify-center rounded-control active:bg-secondary"
        >
          <Text className="font-body-medium text-sm text-primary">{showPassword ? "Hide" : "Show"}</Text>
        </Pressable>
      </View>

      <View className="mt-margin">
        {busy ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Signing in"
            className="min-h-[48px] items-center justify-center rounded-control bg-primary/80"
          >
            <ActivityIndicator color={colors.primaryForeground} />
          </View>
        ) : (
          <Button className="min-h-[48px]" onPress={submit}>
            Sign in
          </Button>
        )}
      </View>

      <View className="mt-inset gap-inline">
        <Button variant="ghost" className="min-h-[48px]" disabled={busy} onPress={() => router.push("/forgot-password")}>
          Forgot your password?
        </Button>
        <Button variant="tinted" className="min-h-[48px]" disabled={busy} onPress={() => router.push("/today-prices")}>
          View today's prices
        </Button>
        <Button variant="ghost" className="min-h-[48px]" disabled={busy} onPress={() => router.push("/contact")}>
          Contact us
        </Button>
      </View>
    </AuthShell>
  );
}
