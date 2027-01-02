import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, MessageCircle, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { detailsProblem, MESSAGE_MAX, PERSON_REQUEST, QUICK_QUESTIONS } from "@/lib/contactChat";

type Stage = "assistant" | "waiting" | "joined";
interface Message { id: string; from: "you" | "team"; name: string | null; text: string; at: string; kind?: "message" | "notice" }
interface Answer { ok: boolean; message: string | null; chatId: string | null; token: string | null; status: "open" | "closed" | null; messages: Message[]; stage?: Stage | null; ticket?: string | null }
interface Saved { chatId: string; token: string; name: string; email: string }
type Step = "details" | "questions" | "chat";

const STORE_KEY = "contact-chat";
const UNREACHABLE = "We could not reach the system. Check your connection and try again.";

async function call(path: string, method: "POST" | "PUT", body: unknown): Promise<Answer> {
  const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error("unreachable");
  return (await response.json()) as Answer;
}

/** Contact us from the sign-in page: name and email, quick answers, then a live chat with the team. */
export function ContactChat({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [closed, setClosed] = useState(false);
  const [stage, setStage] = useState<Stage>("assistant");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const show = useCallback((answer: Answer) => {
    setMessages(answer.messages);
    setClosed(answer.status === "closed");
    setStage(answer.stage ?? "joined");
  }, []);

  // A conversation started earlier in this browser opens again.
  useEffect(() => {
    if (!open || saved) return;
    let kept: Saved | null = null;
    try {
      kept = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null") as Saved | null;
    } catch {
      kept = null;
    }
    if (!kept?.chatId || !kept.token) return;
    const found = kept;
    call("/api/public/contact-chat-messages", "POST", { chatId: found.chatId, token: found.token })
      .then((answer) => {
        if (!answer.ok || answer.status === "closed") return window.localStorage.removeItem(STORE_KEY);
        setSaved(found);
        setName(found.name);
        setEmail(found.email);
        show(answer);
        setStep("chat");
      })
      .catch(() => {});
  }, [open, saved, show]);

  // While the chat is open, new replies are fetched every few seconds.
  useEffect(() => {
    if (!open || step !== "chat" || !saved || closed) return;
    const timer = window.setInterval(() => {
      call("/api/public/contact-chat-messages", "POST", { chatId: saved.chatId, token: saved.token }).then((answer) => { if (answer.ok) show(answer); }).catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [open, step, saved, closed, show]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, step]);

  function next() {
    const wrong = detailsProblem(name, email);
    setProblem(wrong);
    if (!wrong) setStep("questions");
  }

  async function send(wantPerson = false) {
    const text = wantPerson ? PERSON_REQUEST : draft.trim();
    if (busy || !text) return;
    setBusy(true);
    setProblem(null);
    try {
      if (!saved) {
        const answer = await call("/api/public/contact-chat", "POST", { name, email, message: text, source: "web" });
        if (!answer.ok || !answer.chatId || !answer.token) return setProblem(answer.message ?? UNREACHABLE);
        const kept = { chatId: answer.chatId, token: answer.token, name: name.trim(), email: email.trim() };
        setSaved(kept);
        window.localStorage.setItem(STORE_KEY, JSON.stringify(kept));
        show(answer);
      } else {
        const answer = await call("/api/public/contact-chat", "PUT", { chatId: saved.chatId, token: saved.token, message: text, ...(wantPerson ? { wantPerson: true } : {}) });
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
    window.localStorage.removeItem(STORE_KEY);
    setSaved(null);
    setMessages([]);
    setClosed(false);
    setStage("assistant");
    setProblem(null);
    setStep("questions");
  }

  const waiting = step === "chat" && messages.length > 0 && !closed && messages[messages.length - 1]?.from === "you";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-primary" />Contact us</DialogTitle>
          <DialogDescription>
            {step === "details" ? "Tell us who you are, then pick a question or chat with our team." : step === "questions" ? "These are the questions we hear most." : "Our assistant answers first. Ask for a person at any time and a team member joins here. Keep this window open."}
          </DialogDescription>
        </DialogHeader>

        {step === "details" && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); next(); }}>
            <div className="space-y-1.5">
              <Label htmlFor="contact-name">Your name</Label>
              <Input id="contact-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Full name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-email">Email</Label>
              <Input id="contact-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
            </div>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
            <Button type="submit" className="w-full">Continue</Button>
          </form>
        )}

        {step === "questions" && (
          <div className="min-h-0 space-y-3 overflow-y-auto">
            <ul className="space-y-2">
              {QUICK_QUESTIONS.map((q) => (
                <li key={q.id} className="rounded-md border border-border">
                  <button type="button" aria-expanded={opened === q.id} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 text-left text-sm font-medium" onClick={() => setOpened(opened === q.id ? null : q.id)}>
                    <span className="min-w-0">{q.question}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${opened === q.id ? "rotate-180" : ""}`} />
                  </button>
                  {opened === q.id && <p className="px-3 pb-3 text-sm text-muted-foreground">{q.answer}</p>}
                </li>
              ))}
            </ul>
            <Button className="w-full" onClick={() => { setProblem(null); setStep("chat"); }}>Chat with our team</Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep("details")}>Change my name or email</Button>
          </div>
        )}

        {step === "chat" && (
          <>
            <div className="min-h-[160px] flex-1 space-y-3 overflow-y-auto rounded-md border border-border bg-muted/40 p-3" aria-live="polite">
              {!messages.length && <p className="text-sm text-muted-foreground">Write your question below to start the chat.</p>}
              {messages.map((m) =>
                m.kind === "notice" ? (
                  <p key={m.id} className="mx-auto max-w-[90%] rounded-md bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">{m.text}</p>
                ) : (
                  <div key={m.id} className={`flex flex-col ${m.from === "you" ? "items-end" : "items-start"}`}>
                    <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${m.from === "you" ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground border border-border"}`}>
                      {m.from === "team" && <p className="mb-0.5 text-xs text-muted-foreground">{m.name ?? "Great Agro Coffee"}</p>}
                      {m.text}
                    </div>
                    <span className="mt-0.5 text-[11px] text-muted-foreground">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                ),
              )}
              {busy && saved && stage === "assistant" && <p className="text-xs text-muted-foreground">The assistant is answering…</p>}
              {waiting && !busy && stage !== "assistant" && <p className="text-xs text-muted-foreground">{stage === "waiting" ? "Sent. Waiting for a team member to join." : "Sent. Waiting for a reply from our team."}</p>}
              <div ref={end} />
            </div>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
            {closed ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">This chat has ended. A summary has been emailed to you.</p>
                <Button className="w-full" onClick={startOver}>Start a new chat</Button>
              </div>
            ) : (
              <>
              {saved && stage === "assistant" && messages.length > 0 && (
                <Button variant="outline" size="sm" className="w-full" disabled={busy} onClick={() => void send(true)}>Talk to a person</Button>
              )}
              <form className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
                <Textarea aria-label="Your message" rows={2} maxLength={MESSAGE_MAX} value={draft} placeholder="Write a message" onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} />
                <Button type="submit" disabled={busy || !draft.trim()} aria-label="Send">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </form>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
