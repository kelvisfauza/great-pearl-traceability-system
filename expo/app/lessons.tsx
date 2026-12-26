import { Redirect, Stack, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { completeMyLesson, getMyOnboarding, type GetMyOnboardingOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Lesson = GetMyOnboardingOutput["lessons"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; lessons: Lesson[] };

// Guided lessons for a newly approved staff member: one for each tool their account may open.
export default function LessonsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    try {
      const data = await getMyOnboarding();
      setState({ kind: "ready", lessons: data.lessons });
      setOpen((now) => now ?? data.lessons.find((l) => !l.done)?.id ?? null);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({ kind: "error", message: failureWords(error, "load your lessons", "your lessons") });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const lessons = state.kind === "ready" ? state.lessons : [];
  const done = lessons.filter((l) => l.done).length;

  const finish = async (lesson: Lesson) => {
    if (busy) return;
    setBusy(lesson.id);
    // Shown as done at once; put back if the save fails.
    setState((now) => (now.kind === "ready" ? { kind: "ready", lessons: now.lessons.map((l) => (l.id === lesson.id ? { ...l, done: true } : l)) } : now));
    try {
      const answer = await completeMyLesson({ id: lesson.id });
      if (!answer.ok) throw new Error(answer.message);
      success();
      setOpen(lessons.find((l) => !l.done && l.id !== lesson.id)?.id ?? null);
    } catch {
      setState((now) => (now.kind === "ready" ? { kind: "ready", lessons: now.lessons.map((l) => (l.id === lesson.id ? { ...l, done: false } : l)) } : now));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading your lessons" className="gap-stack">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[64px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => { setState({ kind: "loading" }); void load(); }}>
            Try again
          </Button>
        </View>
      ) : null}
      {state.kind === "ready" && lessons.length === 0 ? (
        <View className="rounded-card bg-card p-inset">
          <Text>There are no lessons for your account.</Text>
        </View>
      ) : null}
      {lessons.length > 0 ? (
        <Text className="mb-stack">
          {done === lessons.length ? "You have finished all your lessons. You can read them again any time." : `${done} of ${lessons.length} done. Read each one, try the tool, then mark it done.`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Learn the system", headerBackTitle: "Back" }} />
      <FlatList
        data={lessons}
        keyExtractor={(lesson) => lesson.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.inset, paddingBottom: insets.bottom + space.group, gap: space.stack }]}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => {
          const shown = open === item.id;
          return (
            <View className="rounded-card bg-card">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Lesson ${index + 1}, ${item.title}, ${item.done ? "done" : "not done"}`}
                accessibilityState={{ expanded: shown }}
                onPress={() => setOpen(shown ? null : item.id)}
                className="min-h-[64px] flex-row items-center gap-item p-inset active:opacity-70"
              >
                <View className={`min-h-[32px] min-w-[32px] items-center justify-center rounded-full ${item.done ? "bg-primary" : "bg-secondary"}`}>
                  <Text className={item.done ? "font-body-semibold text-primary-foreground" : "font-body-semibold"}>{index + 1}</Text>
                </View>
                <View className="flex-1">
                  <Text className="font-body-semibold">{item.title}</Text>
                  <Text variant="caption">{item.done ? "Done" : "Not done yet"}</Text>
                </View>
              </Pressable>
              {shown ? (
                <View className="px-inset pb-inset">
                  {item.steps.map((step, at) => (
                    <View key={step} className="mt-stack flex-row gap-stack">
                      <Text className="font-body-semibold">{at + 1}.</Text>
                      <Text className="flex-1">{step}</Text>
                    </View>
                  ))}
                  <View className="mt-item flex-row gap-stack">
                    {item.screen ? (
                      <Button variant="tinted" className="min-h-[48px] flex-1" onPress={() => router.push(item.screen as Href)}>
                        Try it
                      </Button>
                    ) : null}
                    {!item.done ? (
                      <Button className="min-h-[48px] flex-1" disabled={busy === item.id} onPress={() => void finish(item)}>
                        Mark as done
                      </Button>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}
