import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getMyOnboarding, submitMyOnboarding, type GetMyOnboardingOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useStaffSession, type Staff } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: GetMyOnboardingOutput };
type Field = GetMyOnboardingOutput["sections"][number]["fields"][number];

const keyboard = (kind: string) => (kind === "phone" ? "phone-pad" : kind === "number" ? "number-pad" : kind === "date" ? "numbers-and-punctuation" : "default");

/** First sign-in for a new staff member: their details, then the wait for an administrator's approval. */
export function Onboarding({ staff }: { staff: Staff }) {
  const { signOut, retry } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const data = await getMyOnboarding();
      setAnswers((now) => ({ ...(data.details as Record<string, string>), ...now }));
      setState({ kind: "ready", data });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const data = state.kind === "ready" ? state.data : null;
  const waiting = (data?.state ?? staff.onboarding) === "submitted";

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await submitMyOnboarding({ details: answers });
      if (!answer.ok) return setProblem(answer.message);
      await retry();
      await load();
    } catch {
      setProblem("We could not send your details. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const input = (field: Field) =>
    field.kind === "choice" && field.options ? (
      <View className="mt-inline flex-row flex-wrap gap-stack">
        {field.options.map((option) => {
          const on = answers[field.key] === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`${field.label}: ${option}`}
              accessibilityState={{ selected: on }}
              disabled={busy}
              onPress={() => setAnswers((now) => ({ ...now, [field.key]: on && !field.required ? "" : option }))}
              className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-secondary active:opacity-70"}`}
            >
              <Text className={on ? "font-body-semibold text-primary-foreground" : "font-body-medium"}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
    ) : (
      <Input
        className="mt-inline"
        accessibilityLabel={field.label}
        value={answers[field.key] ?? ""}
        onChangeText={(value) => setAnswers((now) => ({ ...now, [field.key]: value }))}
        placeholder={field.hint ?? ""}
        keyboardType={keyboard(field.kind)}
        autoCapitalize={field.kind === "text" ? "words" : "none"}
        autoCorrect={false}
        editable={!busy}
      />
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: insets.top + space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        <Text variant="caption">Great Agro Coffee</Text>
        <Text accessibilityRole="header" className="mt-inline font-display text-foreground" style={{ fontSize: 30, lineHeight: 36 }}>
          {waiting ? "Waiting for approval" : `Welcome, ${staff.name.split(" ")[0] ?? staff.name}`}
        </Text>

        {state.kind === "loading" ? (
          <View accessibilityLabel="Loading" className="mt-group gap-stack">
            {[0, 1, 2].map((i) => (
              <View key={i} className="min-h-[72px] rounded-card bg-muted" />
            ))}
          </View>
        ) : null}
        {state.kind === "error" ? (
          <View className="mt-group rounded-card bg-card p-inset">
            <Text>We could not load your details form. Check your connection and try again.</Text>
            <Button className="mt-item" onPress={() => void load()}>
              Try again
            </Button>
          </View>
        ) : null}

        {data && waiting ? (
          <View className="mt-group rounded-card bg-card p-inset">
            <Text>Your details are with an administrator. You can use the system as soon as they are approved, and you will get a text.</Text>
            <Button className="mt-item min-h-[48px]" onPress={() => void retry().then(load)}>
              Check again
            </Button>
          </View>
        ) : null}

        {data && !waiting ? (
          <View>
            <Text className="mt-stack">Before you start, tell us about yourself. An administrator checks these details and then opens your account.</Text>
            {data.note ? (
              <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
                <Text className="font-body-semibold text-destructive">Please correct this and send again</Text>
                <Text className="mt-inline text-destructive">{data.note}</Text>
              </View>
            ) : null}
            {data.sections.map((section) => (
              <View key={section.title} className="mt-group rounded-card bg-card p-inset">
                <Text accessibilityRole="header" className="font-body-semibold text-lg">
                  {section.title}
                </Text>
                {section.note ? <Text variant="caption">{section.note}</Text> : null}
                {section.fields.map((field) => (
                  <View key={field.key} className="mt-item">
                    <Text className="font-body-medium text-sm">
                      {field.label}
                      {field.required ? "" : " (optional)"}
                    </Text>
                    {input(field)}
                  </View>
                ))}
              </View>
            ))}
            {problem ? (
              <View accessibilityRole="alert" className="mt-item rounded-card bg-destructive/10 p-inset">
                <Text className="text-destructive">{problem}</Text>
              </View>
            ) : null}
            <View className="mt-item">
              {busy ? (
                <View accessibilityRole="progressbar" accessibilityLabel="Sending your details" className="min-h-[48px] items-center justify-center rounded-control bg-primary/80">
                  <ActivityIndicator color={colors.primaryForeground} />
                </View>
              ) : (
                <Button className="min-h-[48px]" onPress={() => void send()}>
                  Send my details for approval
                </Button>
              )}
            </View>
          </View>
        ) : null}

        <Button variant="ghost" className="mt-item min-h-[48px]" disabled={busy} onPress={() => void signOut()}>
          Sign out
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
