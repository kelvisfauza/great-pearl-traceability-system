import { Redirect, Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { createAnnouncement, getAnnouncementDesk } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Desk = { kind: "loading" } | { kind: "error"; message: string } | { kind: "refused" } | { kind: "ready"; departments: string[] };
type Priority = "high" | "medium" | "low";

/** An administrator or HR writes an announcement; it reaches each person's Notifications and phone. */
export default function AnnouncementNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [desk, setDesk] = useState<Desk>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [everyone, setEveryone] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [priority, setPriority] = useState<Priority>("medium");
  const [sendSms, setSendSms] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);
  const ready = phase.kind === "ready";

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setDesk({ kind: "loading" });
    getAnnouncementDesk()
      .then((answer) => live && setDesk(answer.canCreate ? { kind: "ready", departments: answer.departments } : { kind: "refused" }))
      .catch((error: unknown) => {
        if (!live) return;
        if (signedOut(error)) return void recheckSession();
        setDesk({ kind: "error", message: failureWords(error, "open announcements", "Announcements") });
      });
    return () => {
      live = false;
    };
  }, [ready, attempt, recheckSession]);

  if (!ready) return <Redirect href="/" />;

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setProblem(null);
    setConfirming(false);
  };
  const review = () => {
    if (!title.trim()) return setProblem("Give the announcement a title.");
    if (!message.trim()) return setProblem("Write the announcement.");
    if (!everyone && chosen.length === 0) return setProblem("Choose who receives it: everyone, or at least one department.");
    setProblem(null);
    setConfirming(true);
  };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await createAnnouncement({ title: title.trim(), message: message.trim(), everyone, departments: everyone ? [] : chosen, priority, sendSms });
      if (!answer.ok) {
        setConfirming(false);
        return setProblem(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 7000 });
      if (router.canGoBack()) router.back();
      else router.replace("/notifications");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setConfirming(false);
      setProblem("We could not tell whether the announcement was sent. Check Notifications before sending it again.");
    } finally {
      setBusy(false);
    }
  };
  const who = everyone ? "every active member of staff" : chosen.length === 1 ? `everyone in ${chosen[0]}` : `everyone in ${chosen.length} departments`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "New announcement", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.margin, paddingBottom: space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }]}
      >
        {desk.kind === "loading" ? (
          <View accessibilityLabel="Loading" className="gap-item">
            <View className="min-h-[52px] rounded-card bg-muted" />
            <View className="min-h-[140px] rounded-card bg-muted" />
          </View>
        ) : desk.kind === "error" ? (
          <View className="rounded-card bg-card p-inset">
            <Text>{desk.message}</Text>
            <Button className="mt-item" onPress={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </View>
        ) : desk.kind === "refused" ? (
          <View className="rounded-card bg-card p-inset">
            <Text className="font-body-semibold">Announcements are sent by administrators and HR</Text>
            <Text variant="caption" className="mt-inline">
              Ask one of them to send it for you.
            </Text>
          </View>
        ) : (
          <>
            <Text className="mb-stack font-body-medium">Title</Text>
            <Input accessibilityLabel="Announcement title" placeholder="e.g. Office closed on Friday" maxLength={150} value={title} onChangeText={edit(setTitle)} />
            <Text className="mb-stack mt-group font-body-medium">Announcement</Text>
            <Input accessibilityLabel="Announcement" placeholder="What should everyone know?" multiline maxLength={2000} className="min-h-[140px]" style={{ textAlignVertical: "top" }} value={message} onChangeText={edit(setMessage)} />

            <Text className="mb-stack mt-group font-body-medium">Who receives it</Text>
            <Choice label="Who receives it" value={everyone ? "all" : "some"} onChange={(value) => edit(setEveryone)(value === "all")} options={[{ value: "all", label: "Everyone" }, { value: "some", label: "Departments" }]} />
            {!everyone ? (
              <View className="mt-stack flex-row flex-wrap gap-stack">
                {desk.departments.map((name) => {
                  const on = chosen.includes(name);
                  return (
                    <Pressable
                      key={name}
                      accessibilityRole="checkbox"
                      accessibilityLabel={name}
                      aria-checked={on}
                      onPress={() => edit(setChosen)(on ? chosen.filter((entry) => entry !== name) : [...chosen, name])}
                      className={`min-h-[44px] items-center justify-center rounded-full px-4 ${on ? "bg-primary" : "bg-input active:bg-secondary"}`}
                    >
                      <Text className={on ? "font-body-medium text-primary-foreground" : "font-body-medium"}>{name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Text className="mb-stack mt-group font-body-medium">Importance</Text>
            <Choice label="Importance" value={priority} onChange={edit(setPriority)} options={[{ value: "high", label: "Urgent" }, { value: "medium", label: "Normal" }, { value: "low", label: "Low" }]} />

            <View className="mt-group min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack">
              <View className="flex-1">
                <Text className="font-body-medium">Also send it as a text</Text>
                <Text variant="caption">Texts cost money. Without this it goes to the app and Notifications only.</Text>
              </View>
              <Switch accessibilityLabel="Also send it as a text" value={sendSms} onValueChange={edit(setSendSms)} trackColor={{ true: colors.primary }} />
            </View>
          </>
        )}
      </ScrollView>
      {desk.kind === "ready" ? (
        <View
          onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
          className="border-t-hairline border-border bg-background"
          style={{ paddingTop: space.item, paddingBottom: insets.bottom + space.item, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin }}
        >
          <View style={readable}>
            {problem ? (
              <Text accessibilityRole="alert" className="mb-item text-destructive">
                {problem}
              </Text>
            ) : null}
            {confirming ? (
              <>
                <Text className="mb-item">
                  Send this to {who}
                  {sendSms ? ", and text it to their phones" : ""}? It cannot be taken back.
                </Text>
                <View className="flex-row gap-stack">
                  <Button variant="ghost" className="min-h-[52px] flex-1" disabled={busy} onPress={() => setConfirming(false)}>
                    Cancel
                  </Button>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Yes, send it"
                    accessibilityState={{ disabled: busy, busy }}
                    disabled={busy}
                    onPress={() => void send()}
                    className="min-h-[52px] flex-[2] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
                  >
                    {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <Text className="font-body-semibold text-primary-foreground">Yes, send it</Text>}
                  </Pressable>
                </View>
              </>
            ) : (
              <Button className="min-h-[52px]" onPress={review}>
                Review and send
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
