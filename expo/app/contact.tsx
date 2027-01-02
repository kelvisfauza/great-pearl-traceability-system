import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getContactHelp, readContactChat, sendContactChatMessage, startContactChat, type GetContactHelpOutput, type ReadContactChatOutput } from "@/lib/api.gen";
import { ugandaTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

type Question = GetContactHelpOutput["questions"][number];
type Message = ReadContactChatOutput["messages"][number];
type Step = "details" | "questions" | "chat";
interface Saved { chatId: string; token: string; name: string; email: string }

const STORE_KEY = "contact-chat";
// The words sent when the visitor presses Talk to a person.
const PERSON_REQUEST = "I would like to talk to a person.";
const UNREACHABLE = "We could not reach the system. Check your connection and try again.";

// Contact us from the sign-in screen: name and email, quick answers, then a live chat with the team.
export default function ContactScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [closed, setClosed] = useState(false);
  // assistant: the assistant is answering; waiting: the team was asked to join; anything else: a person is in the chat.
  const [stage, setStage] = useState<string>("assistant");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);

  const show = useCallback((answer: ReadContactChatOutput) => {
    setMessages(answer.messages);
    setClosed(answer.status === "closed");
    setStage(answer.stage ?? "joined");
  }, []);

  // A conversation started earlier on this phone opens again.
  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        const kept = raw ? (JSON.parse(raw) as Saved) : null;
        if (!kept?.chatId || !kept.token) return;
        const answer = await readContactChat({ chatId: kept.chatId, token: kept.token });
        if (!answer.ok || answer.status === "closed") return void AsyncStorage.removeItem(STORE_KEY);
        setSaved(kept);
        setName(kept.name);
        setEmail(kept.email);
        show(answer);
        setStep("chat");
      } catch {
        // Nothing kept, or no connection: the screen simply starts from the beginning.
      }
    })();
  }, [show]);

  useEffect(() => {
    if (step !== "questions" || questions) return;
    getContactHelp().then((answer) => setQuestions(answer.questions)).catch(() => setQuestions([]));
  }, [step, questions]);

  // While the chat is open, new replies are fetched every few seconds.
  useEffect(() => {
    if (step !== "chat" || !saved || closed) return;
    const timer = setInterval(() => {
      readContactChat({ chatId: saved.chatId, token: saved.token }).then((answer) => { if (answer.ok) show(answer); }).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [step, saved, closed, show]);

  function next() {
    if (name.trim().length < 2) return setProblem("Enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setProblem("Enter an email address we can reply to.");
    setProblem(null);
    setStep("questions");
  }

  async function send(wantPerson = false) {
    const text = wantPerson ? PERSON_REQUEST : draft.trim();
    if (busy || !text) return;
    setBusy(true);
    setProblem(null);
    try {
      if (!saved) {
        const answer = await startContactChat({ name: name.trim(), email: email.trim(), message: text, source: "phone" });
        if (!answer.ok || !answer.chatId || !answer.token) return setProblem(answer.message ?? UNREACHABLE);
        const kept = { chatId: answer.chatId, token: answer.token, name: name.trim(), email: email.trim() };
        setSaved(kept);
        void AsyncStorage.setItem(STORE_KEY, JSON.stringify(kept));
        show(answer);
      } else {
        const answer = await sendContactChatMessage({ chatId: saved.chatId, token: saved.token, message: text, ...(wantPerson ? { wantPerson: true } : {}) });
        if (answer.chatId) show(answer);
        if (!answer.ok) return setProblem(answer.message ?? UNREACHABLE);
      }
      if (!wantPerson) setDraft("");
    } catch {
      setProblem(UNREACHABLE);
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    void AsyncStorage.removeItem(STORE_KEY);
    setSaved(null);
    setMessages([]);
    setClosed(false);
    setStage("assistant");
    setProblem(null);
    setStep("questions");
  }

  const alert = problem ? (
    <View accessibilityRole="alert" className="mt-item rounded-control bg-destructive/10 p-item">
      <Text className="text-[15px] leading-[21px] text-destructive">{problem}</Text>
    </View>
  ) : null;

  const header = (
    <View style={{ paddingBottom: space.item }}>
      {step === "details" ? (
        <>
          <Text variant="caption">Tell us who you are, then pick a question or chat with our team.</Text>
          <Text className="mt-inset font-body-medium text-sm">Your name</Text>
          <Input className="mt-inline" accessibilityLabel="Your name" value={name} onChangeText={setName} placeholder="Full name" autoComplete="name" returnKeyType="next" />
          <Text className="mt-inset font-body-medium text-sm">Email</Text>
          <Input className="mt-inline" accessibilityLabel="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" returnKeyType="done" onSubmitEditing={next} />
          {alert}
          <Button className="mt-margin min-h-[48px]" onPress={next}>
            Continue
          </Button>
        </>
      ) : null}
      {step === "questions" ? (
        <>
          <Text variant="caption">Hello {name.trim().split(" ")[0]}. These are the questions we hear most.</Text>
          <View className="mt-item gap-stack">
            {questions === null ? (
              <View accessibilityLabel="Loading the questions" className="gap-stack">
                {[0, 1, 2].map((i) => <View key={i} className="min-h-[48px] rounded-control bg-muted" />)}
              </View>
            ) : (
              questions.map((q) => (
                <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ expanded: opened === q.id }} className="min-h-[48px] justify-center rounded-control bg-card px-4 py-3 active:opacity-80" onPress={() => setOpened(opened === q.id ? null : q.id)}>
                  <Text className="font-body-medium">{q.question}</Text>
                  {opened === q.id ? <Text className="mt-stack text-[15px] leading-[21px] text-muted-foreground">{q.answer}</Text> : null}
                </Pressable>
              ))
            )}
          </View>
          <Button className="mt-margin min-h-[48px]" onPress={() => { setProblem(null); setStep("chat"); }}>
            Chat with our team
          </Button>
          <Button variant="ghost" className="mt-inline min-h-[48px]" onPress={() => setStep("details")}>
            Change my name or email
          </Button>
        </>
      ) : null}
      {step === "chat" && !messages.length ? (
        <Text variant="caption">Write your question below. Our assistant answers first; ask for a person at any time and a team member joins here. Keep this screen open.</Text>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Contact us", headerBackTitle: "Back" }} />
        <FlatList
          ref={list}
          data={step === "chat" ? messages : []}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          onContentSizeChange={() => { if (step === "chat") list.current?.scrollToEnd({ animated: true }); }}
          contentContainerStyle={[readable, { padding: space.inset, paddingBottom: space.inset + (step === "chat" ? 0 : insets.bottom) }]}
          ListHeaderComponent={header}
          renderItem={({ item }) =>
            item.kind === "notice" ? (
              <View className="mb-stack items-center">
                <View className="max-w-[90%] rounded-control bg-muted px-4 py-2">
                  <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">{item.text}</Text>
                </View>
              </View>
            ) : (
              <View className={item.from === "you" ? "mb-stack items-end" : "mb-stack items-start"}>
                <View className={item.from === "you" ? "max-w-[85%] rounded-card bg-primary px-4 py-3" : "max-w-[85%] rounded-card bg-card px-4 py-3"}>
                  {item.from === "team" ? <Text className="mb-inline text-[13px] text-muted-foreground">{item.name ?? "Great Agro Coffee"}</Text> : null}
                  <Text className={item.from === "you" ? "text-[15px] leading-[21px] text-primary-foreground" : "text-[15px] leading-[21px]"}>{item.text}</Text>
                </View>
                <Text className="mt-inline text-[13px] text-muted-foreground">{ugandaTime(item.at)}</Text>
              </View>
            )
          }
          ListFooterComponent={
            step === "chat" && busy && saved && stage === "assistant" ? (
              <Text variant="caption" accessibilityLiveRegion="polite">The assistant is answering…</Text>
            ) : step === "chat" && messages.length > 0 && !closed && stage !== "assistant" && messages[messages.length - 1]?.from === "you" ? (
              <Text variant="caption" accessibilityLiveRegion="polite">{stage === "waiting" ? "Sent. Waiting for a team member to join." : "Sent. Waiting for a reply from our team."}</Text>
            ) : undefined
          }
        />
        {step === "chat" ? (
          <View style={{ paddingHorizontal: space.inset, paddingTop: space.stack, paddingBottom: insets.bottom + space.stack }}>
            {alert}
            {closed ? (
              <View className="gap-stack">
                <Text variant="caption">This chat has ended. A summary has been emailed to you.</Text>
                <Button className="min-h-[48px]" onPress={startOver}>Start a new chat</Button>
              </View>
            ) : (
              <>
              {saved && stage === "assistant" && messages.length > 0 ? (
                <Button variant="ghost" className="min-h-[44px]" disabled={busy} onPress={() => void send(true)}>Talk to a person</Button>
              ) : null}
              <View className="mt-stack flex-row items-end gap-stack">
                <Input className="flex-1" accessibilityLabel="Your message" value={draft} onChangeText={setDraft} placeholder="Write a message" multiline maxLength={1000} />
                {busy ? (
                  <View accessibilityRole="progressbar" accessibilityLabel="Sending" className="min-h-[48px] min-w-[72px] items-center justify-center rounded-control bg-primary/80">
                    <ActivityIndicator color={colors.primaryForeground} />
                  </View>
                ) : (
                  <Button className="min-h-[48px] min-w-[72px]" disabled={!draft.trim()} onPress={() => void send()}>Send</Button>
                )}
              </View>
              </>
            )}
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
