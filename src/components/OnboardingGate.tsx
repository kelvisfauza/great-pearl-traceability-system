import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CheckCircle2, GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { fetchMyOnboarding, finishLesson, sendMyOnboarding, type MyOnboarding, type OnboardingField } from "@/lib/onboardingClient";

const blocked = (state: string) => state === "required" || state === "sent_back" || state === "submitted";

/**
 * A new staff member's first sign-in on the website: their details (personal, contacts, education, bank and
 * mobile money), the wait for an administrator, and after approval the guided lessons. Staff who were never
 * asked see nothing.
 */
const OnboardingGate = () => {
  const { employee, signOut } = useAuth() as { employee: { authUserId?: string; id?: string } | null; signOut?: () => Promise<void> };
  const navigate = useNavigate();
  const [data, setData] = useState<MyOnboarding | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [shown, setShown] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const found = await fetchMyOnboarding();
      setData(found);
      setAnswers((now) => ({ ...found.details, ...now }));
      if (found.state === "approved" && !found.trainingDone) {
        setLessonsOpen(true);
        setShown((now) => now ?? found.lessons.find((lesson) => !lesson.done)?.id ?? null);
      }
    } catch {
      // A check that fails leaves the page as it is; it runs again at the next sign-in.
    }
  }, []);

  useEffect(() => {
    if (!employee?.authUserId || employee.id === "main-admin") return;
    void load();
  }, [employee?.authUserId, employee?.id, load]);

  if (!data || data.state === "none") return null;

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await sendMyOnboarding(answers);
      if (!answer.ok) setProblem(answer.message);
      else await load();
    } catch {
      setProblem("We could not send your details. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const done = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await finishLesson(id);
      await load();
      setShown(data.lessons.find((lesson) => !lesson.done && lesson.id !== id)?.id ?? null);
    } catch {
      // Left unmarked; the person can press it again.
    } finally {
      setBusy(false);
    }
  };

  const input = (field: OnboardingField) =>
    field.kind === "choice" && field.options ? (
      <select
        id={`ob-${field.key}`}
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        value={answers[field.key] ?? ""}
        disabled={busy}
        onChange={(event) => setAnswers((now) => ({ ...now, [field.key]: event.target.value }))}
      >
        <option value="">Choose</option>
        {field.options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    ) : (
      <Input
        id={`ob-${field.key}`}
        type={field.kind === "date" ? "date" : "text"}
        inputMode={field.kind === "phone" || field.kind === "number" ? "numeric" : undefined}
        placeholder={field.hint ?? ""}
        value={answers[field.key] ?? ""}
        disabled={busy}
        onChange={(event) => setAnswers((now) => ({ ...now, [field.key]: event.target.value }))}
      />
    );

  if (blocked(data.state)) {
    const waiting = data.state === "submitted";
    return (
      <Dialog open>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto [&>button]:hidden" onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{waiting ? "Waiting for approval" : "Welcome to Great Agro Coffee"}</DialogTitle>
            <DialogDescription>
              {waiting
                ? "Your details are with an administrator. You can use the system as soon as they are approved, and you will get a text."
                : "Before you start, tell us about yourself. An administrator checks these details and then opens your account."}
            </DialogDescription>
          </DialogHeader>
          {!waiting ? (
            <div className="space-y-6">
              {data.note ? (
                <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <p className="font-semibold">Please correct this and send again</p>
                  <p>{data.note}</p>
                </div>
              ) : null}
              {data.sections.map((section) => (
                <section key={section.title} className="space-y-3">
                  <div>
                    <h3 className="font-semibold">{section.title}</h3>
                    {section.note ? <p className="text-sm text-muted-foreground">{section.note}</p> : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {section.fields.map((field) => (
                      <div key={field.key} className="space-y-1">
                        <Label htmlFor={`ob-${field.key}`}>
                          {field.label}
                          {field.required ? "" : " (optional)"}
                        </Label>
                        {input(field)}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
            </div>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => void signOut?.()}>Sign out</Button>
            {waiting ? (
              <Button disabled={busy} onClick={() => void load()}>Check again</Button>
            ) : (
              <Button disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : "Send my details for approval"}</Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (data.state !== "approved" || data.lessons.length === 0) return null;
  const finished = data.lessons.filter((lesson) => lesson.done).length;
  return (
    <>
      {!data.trainingDone && !lessonsOpen ? (
        <Button className="fixed bottom-4 left-4 z-40 shadow-lg" onClick={() => setLessonsOpen(true)}>
          <GraduationCap className="mr-2 h-4 w-4" />
          Lessons: {finished} of {data.lessons.length}
        </Button>
      ) : null}
      <Dialog open={lessonsOpen} onOpenChange={setLessonsOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Learn the system</DialogTitle>
            <DialogDescription>
              {finished === data.lessons.length ? "You have finished all your lessons." : `${finished} of ${data.lessons.length} done. Read each one, try the tool, then mark it done.`}
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-2">
            {data.lessons.map((lesson, index) => (
              <li key={lesson.id} className="rounded-md border">
                <button type="button" className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={shown === lesson.id} onClick={() => setShown(shown === lesson.id ? null : lesson.id)}>
                  {lesson.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /> : <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>}
                  <span className="min-w-0 flex-1 font-medium">{lesson.title}</span>
                </button>
                {shown === lesson.id ? (
                  <div className="space-y-3 px-3 pb-3">
                    <ol className="list-decimal space-y-1 pl-5 text-sm">
                      {lesson.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <div className="flex flex-wrap gap-2">
                      {lesson.page ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setLessonsOpen(false);
                            void navigate({ to: lesson.page as string } as never);
                          }}
                        >
                          Try it
                        </Button>
                      ) : null}
                      {!lesson.done ? <Button size="sm" disabled={busy} onClick={() => void done(lesson.id)}>Mark as done</Button> : null}
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default OnboardingGate;
