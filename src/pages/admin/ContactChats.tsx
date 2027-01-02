import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send } from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { MESSAGE_MAX, messageProblem, cleanMessage, ticketNumber } from "@/lib/contactChat";

interface Chat { id: string; visitor_name: string; visitor_email: string; source: string; status: string; stage: string; handled_by: string | null; last_sender: string; last_message_at: string; created_at: string; closed_by: string | null; close_reason: string | null; summary: string | null }
interface Message { id: string; sender: string; admin_name: string | null; admin_user_id: string | null; body: string; created_at: string; event: string | null }

// The tables are newer than the generated types.
const db = supabase as any;
const when = (iso: string) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The shared inbox for Contact us chats started on the sign-in screens. Every administrator sees the same list. */
export default function ContactChats() {
  const { user, employee } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [ending, setEnding] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const chats = useQuery({
    queryKey: ["contact-chats"],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await db.from("contact_chats").select("id, visitor_name, visitor_email, source, status, stage, handled_by, last_sender, last_message_at, created_at, closed_by, close_reason, summary").order("last_message_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as Chat[];
    },
  });
  const current = chats.data?.find((chat) => chat.id === selected) ?? null;
  const thread = useQuery({
    queryKey: ["contact-chat-messages", selected],
    enabled: !!selected,
    refetchInterval: 4000,
    queryFn: async () => {
      const { data, error } = await db.from("contact_chat_messages").select("id, sender, admin_name, admin_user_id, body, created_at, event").eq("chat_id", selected).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      return (data ?? []) as Message[];
    },
  });
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [thread.data?.length, selected]);

  const refresh = () => { void qc.invalidateQueries({ queryKey: ["contact-chats"] }); void qc.invalidateQueries({ queryKey: ["contact-chat-messages", selected] }); };
  const failed = (error: unknown) => toast({ title: "Could not save", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });

  const reply = useMutation({
    mutationFn: async () => {
      const wrong = messageProblem(draft);
      if (wrong) throw new Error(wrong);
      if (!selected || !user?.id) throw new Error("Choose a conversation first.");
      const { error } = await db.from("contact_chat_messages").insert({ chat_id: selected, sender: "admin", admin_name: employee?.name || "Administrator", admin_user_id: user.id, body: cleanMessage(draft) });
      if (error) throw error;
    },
    onSuccess: () => { setDraft(""); refresh(); },
    onError: failed,
  });
  const join = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const { data, error } = await db.rpc("contact_chat_join", { p_chat_id: selected });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "You could not join this chat.");
    },
    onSuccess: refresh,
    onError: failed,
  });
  // Ending a chat tells the visitor who ended it and why, closes the ticket and emails them what it was about.
  const endChat = useMutation({
    mutationFn: async (reason: "inactivity" | "resolved") => {
      if (!selected) throw new Error("Choose a conversation first.");
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error("Sign in again to end this chat.");
      const response = await fetch("/api/public/contact-chat-close", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ chatId: selected, reason }) });
      const answer = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!response.ok || !answer?.ok) throw new Error(answer?.message || "The chat could not be ended. Try again.");
      return answer.message ?? "The chat was ended.";
    },
    onSuccess: (message) => { setEnding(false); toast({ title: "Chat ended", description: message }); refresh(); },
    onError: failed,
  });
  const reopen = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const { data, error } = await db.from("contact_chats").update({ status: "open", closed_at: null, updated_at: new Date().toISOString() }).eq("id", selected).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("You do not have permission to change this conversation.");
    },
    onSuccess: refresh,
    onError: failed,
  });
  const joined = (thread.data ?? []).some((m) => m.event === "joined" && m.admin_user_id === user?.id);
  const needsPerson = (chat: Chat) => chat.status === "open" && (chat.stage === "waiting" || (chat.stage === "joined" && chat.last_sender === "visitor"));

  const waiting = (chats.data ?? []).filter(needsPerson).length;

  return (
    <DashboardLayout title="Contact chats" subtitle="Messages from the Contact us chat on the sign-in screens">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><MessageCircle className="h-5 w-5" />Conversations {waiting > 0 && <Badge>{waiting} waiting</Badge>}</CardTitle>
            <CardDescription>Shared by all administrators. The assistant answers first; a chat shows Waiting when a person is needed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {chats.error && <p role="alert" className="text-sm text-destructive">The conversations could not be loaded. Reload to try again.</p>}
            {chats.data && !chats.data.length && <p className="text-sm text-muted-foreground">No one has used Contact us yet. New chats appear here and in your notifications.</p>}
            {(chats.data ?? []).map((chat) => (
              <button key={chat.id} type="button" onClick={() => { setSelected(chat.id); setEnding(false); }} aria-pressed={selected === chat.id}
                className={`w-full rounded-md border p-3 text-left transition-colors ${selected === chat.id ? "border-primary bg-accent" : "border-border hover:bg-muted"}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="truncate text-sm font-medium">{chat.visitor_name}</span>
                  {chat.status === "closed" ? <Badge variant="secondary">Ended</Badge> : needsPerson(chat) ? <Badge>Waiting</Badge> : chat.stage === "assistant" ? <Badge variant="outline">Assistant</Badge> : <Badge variant="outline">Replied</Badge>}
                </div>
                <p className="truncate text-xs text-muted-foreground">{chat.visitor_email}</p>
                <p className="text-xs text-muted-foreground">{chat.source === "phone" ? "Phone app" : "Website"} · {when(chat.last_message_at)}{chat.handled_by ? ` · ${chat.handled_by}` : ""}</p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          {!current ? (
            <CardContent className="p-6 text-sm text-muted-foreground">Choose a conversation to read it and reply.</CardContent>
          ) : (
            <>
              <CardHeader>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">{current.visitor_name}</CardTitle>
                    <CardDescription className="break-all">{current.visitor_email} · ticket {ticketNumber(current.id)} · started {when(current.created_at)}</CardDescription>
                  </div>
                  {current.status === "closed" ? (
                    <Button variant="outline" size="sm" disabled={reopen.isPending} onClick={() => reopen.mutate()}>Reopen</Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled={endChat.isPending} onClick={() => setEnding((open) => !open)}>End chat</Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {ending && current.status !== "closed" && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <p className="text-sm font-medium">Why is this chat ending?</p>
                    <p className="text-xs text-muted-foreground">The visitor reads that you ended the chat and is emailed what it was about. The ticket is closed.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={endChat.isPending} onClick={() => endChat.mutate("inactivity")}>No reply from the visitor</Button>
                      <Button size="sm" variant="secondary" disabled={endChat.isPending} onClick={() => endChat.mutate("resolved")}>The question is answered</Button>
                      <Button size="sm" variant="ghost" disabled={endChat.isPending} onClick={() => setEnding(false)}>Cancel</Button>
                    </div>
                    {endChat.isPending && <p className="text-xs text-muted-foreground">Ending the chat and writing the summary…</p>}
                  </div>
                )}
                <div className="max-h-[55vh] min-h-[200px] space-y-3 overflow-y-auto rounded-md border border-border bg-muted/40 p-3">
                  {thread.error && <p role="alert" className="text-sm text-destructive">The messages could not be loaded.</p>}
                  {(thread.data ?? []).map((m) => m.sender === "system" ? (
                    <p key={m.id} className="mx-auto max-w-[90%] rounded-md bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">{m.body} · {when(m.created_at)}</p>
                  ) : (
                    <div key={m.id} className={`flex flex-col ${m.sender === "visitor" ? "items-start" : "items-end"}`}>
                      <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${m.sender === "admin" ? "bg-primary text-primary-foreground" : m.sender === "bot" ? "border border-dashed border-border bg-background text-foreground" : "border border-border bg-card text-card-foreground"}`}>{m.body}</div>
                      <span className="mt-0.5 text-[11px] text-muted-foreground">{m.sender === "admin" ? m.admin_name || "Administrator" : m.sender === "bot" ? "Assistant" : current.visitor_name} · {when(m.created_at)}</span>
                    </div>
                  ))}
                  <div ref={end} />
                </div>
                {current.status === "closed" ? (
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>This chat was ended{current.closed_by ? ` by ${current.closed_by}` : ""}{current.close_reason === "inactivity" ? " because the visitor did not reply" : ""}. Reopen it to reply.</p>
                    {current.summary && <p><span className="font-medium text-foreground">What it was about:</span> {current.summary}</p>}
                  </div>
                ) : (
                  <>
                  {!joined && (
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border p-3">
                      <p className="min-w-0 text-sm text-muted-foreground">{current.stage === "assistant" ? "The assistant is answering. Join to take over." : current.stage === "waiting" ? "The visitor is waiting for a person." : `${current.handled_by ?? "A colleague"} is in this chat.`} The visitor is told that you joined.</p>
                      <Button size="sm" disabled={join.isPending} onClick={() => join.mutate()}>Join chat</Button>
                    </div>
                  )}
                  <form className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" onSubmit={(event) => { event.preventDefault(); reply.mutate(); }}>
                    <Textarea aria-label="Your reply" rows={2} maxLength={MESSAGE_MAX} value={draft} placeholder="Write a reply" onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); reply.mutate(); } }} />
                    <Button type="submit" disabled={reply.isPending || !draft.trim()}><Send className="mr-2 h-4 w-4" />Send</Button>
                  </form>
                  </>
                )}
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
