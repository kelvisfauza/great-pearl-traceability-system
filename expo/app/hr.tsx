import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { createApplicantCredentials, getHrDesk, resendApplicantCredentials, type GetHrDeskOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Applicant = GetHrDeskOutput["applicants"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: GetHrDeskOutput };

function Row({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} className="min-h-[64px] justify-center rounded-card bg-card p-inset active:bg-secondary">
      <Text className="font-body-semibold">{title}</Text>
      <Text variant="caption">{detail}</Text>
    </Pressable>
  );
}

// Human Resources on the phone: new users, sign-in details for job applicants, and the reviews waiting.
export default function HrScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [department, setDepartment] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getHrDesk() });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "load Human Resources", "Human Resources") });
      }
    },
    [recheckSession],
  );

  useFocusEffect(
    useCallback(() => {
      if (ready) void load(state.kind === "ready");
      // Only when the screen comes back into view.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, ready]),
  );

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const make = async (applicant: Applicant) => {
    if (busy) return;
    if (department.trim().length < 2) return setProblem("Enter the department this person will work in.");
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await createApplicantCredentials({ applicationId: applicant.id, department: department.trim() });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      setPicked(null);
      setDepartment("");
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not tell whether the sign-in was created. Pull down to refresh and check before trying again.");
      await load(true);
    } finally {
      setBusy(false);
    }
  };

  const resend = async (applicant: Applicant) => {
    if (busy) return;
    setBusy(true);
    setResending(applicant.id);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await resendApplicantCredentials({ applicationId: applicant.id });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem("We could not tell whether the sign-in details were sent again. Ask the person to check their email before trying again.");
    } finally {
      setBusy(false);
      setResending(null);
    }
  };

  const header = (
    <View>
      {notice ? (
        <View accessibilityRole="alert" className="mb-item rounded-card bg-primary/10 p-inset">
          <Text>{notice}</Text>
        </View>
      ) : null}
      {problem ? (
        <View accessibilityRole="alert" className="mb-item rounded-card bg-destructive/10 p-inset">
          <Text className="text-destructive">{problem}</Text>
        </View>
      ) : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading Human Resources" className="gap-stack">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[64px] rounded-card bg-muted" />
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
      {desk ? (
        <View className="gap-stack">
          {desk.canCreateUsers ? <Row title="Create a new user" detail="Make a sign-in and password for a new staff member" onPress={() => router.push("/hr-user-new")} /> : null}
          {desk.canReview ? (
            <>
              <Row title="New staff details" detail={desk.waitingReviews ? `${desk.waitingReviews} waiting for your review` : "None waiting for review"} onPress={() => router.push("/hr-reviews")} />
              <Row title="Password resets" detail={desk.waitingResets ? `${desk.waitingResets} waiting for approval` : "None waiting for approval"} onPress={() => router.push("/password-resets")} />
            </>
          ) : null}
          <Text accessibilityRole="header" className="mt-group font-body-semibold text-lg">
            Job applications
          </Text>
          {desk.applicants.length === 0 ? (
            <View className="rounded-card bg-card p-inset">
              <Text>No job applications yet. They appear here once people apply.</Text>
            </View>
          ) : (
            <Text variant="caption">Create credentials makes the person's sign-in and emails it to them, with a text asking them to check their email.</Text>
          )}
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Human Resources", headerBackTitle: "Back" }} />
        <FlatList
          data={desk?.applicants ?? []}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group, gap: space.stack }]}
          ListHeaderComponent={header}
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
          renderItem={({ item }) => (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{item.name}</Text>
              <Text variant="caption">
                {[item.job, item.status, item.refCode].filter(Boolean).join(" · ")}
              </Text>
              <Text variant="caption" className="mt-inline">
                {item.email ?? "No email on the application"}
                {item.phone ? ` · ${item.phone}` : ""}
              </Text>
              {item.credentialsCreated ? (
                <View className="mt-stack">
                  <Text>{item.canResend ? "Sign-in created. They have not signed in yet." : "Sign-in created, and they have signed in."}</Text>
                  {item.canResend ? (
                    <>
                      <Text variant="caption" className="mt-inline">
                        If the email did not reach them, send it again. This makes a new temporary password; any earlier one stops working.
                      </Text>
                      <Button variant="tinted" className="mt-stack min-h-[48px]" disabled={busy} onPress={() => void resend(item)}>
                        {resending === item.id ? "Sending…" : "Send sign-in details again"}
                      </Button>
                    </>
                  ) : null}
                </View>
              ) : item.hasAccount ? (
                <Text className="mt-stack">Already a staff member with an account.</Text>
              ) : item.status === "Rejected" ? null : !item.email ? (
                <Text className="mt-stack">Add an email to this application on the website before creating a sign-in.</Text>
              ) : picked === item.id ? (
                <View className="mt-stack">
                  <Text className="font-body-medium text-sm">Department</Text>
                  <Input className="mt-inline" accessibilityLabel="Department" value={department} onChangeText={setDepartment} placeholder={desk?.departments[0] ?? "For example Store"} autoCapitalize="words" editable={!busy} />
                  <Text variant="caption" className="mt-stack">
                    The sign-in is emailed to {item.email}. This cannot be undone from the phone.
                  </Text>
                  <View className="mt-stack flex-row gap-stack">
                    <Button variant="ghost" className="min-h-[48px] flex-1" disabled={busy} onPress={() => { setPicked(null); setProblem(null); }}>
                      Cancel
                    </Button>
                    <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => void make(item)}>
                      {busy ? "Creating…" : "Create and send"}
                    </Button>
                  </View>
                </View>
              ) : (
                <Button variant="tinted" className="mt-stack min-h-[48px]" disabled={busy} onPress={() => { setPicked(item.id); setDepartment(""); setProblem(null); setNotice(null); }}>
                  Create credentials
                </Button>
              )}
            </View>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
