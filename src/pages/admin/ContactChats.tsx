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
import { MESSAGE_MAX, messageProblem, cleanMessage } from "@/lib/contactChat";

interface Chat { id: string; visitor_name: string; visitor_email: string; source: string; status: string; handled_by: string | null; last_sender: string; last_message_at: string; created_at: string }
interface Message { id: string; sender: string; admin_name: string | null; body: string; created_at: string }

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
  const end = useRef<HTMLDivElement>(null);

  const chats = useQuery({
    queryKey: ["contact-chats"],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await db.from("contact_chats").select("id, visitor_name, visitor_email, source, status, handled_by, last_sender, last_message_at, created_at").order("last_message_at", { ascending: false }).limit(100);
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
      const { data, error } = await db.from("contact_chat_messages").select("id, sender, admin_name, body, created_at").eq("chat_id", selected).order("created_at", { ascending: true }).limit(300);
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
  const setStatus = useMutation({
    mutationFn: async (status: "open" | "closed") => {
      if (!selected) return;
      const { data, error } = await db.from("contact_chats").update({ status, closed_at: status === "closed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", selected).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("You do not have permission to change this conversation.");
    },
    onSuccess: refresh,
    onError: failed,
  });

  const waiting = (chats.data ?? []).filter((chat) => chat.status === "open" && chat.last_sender === "visitor").length;

  return (
    <DashboardLayout title="Contact chats" subtitle="Messages from the Contact us chat on the sign-in screens">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><MessageCircle className="h-5 w-5" />Conversations {waiting > 0 && <Badge>{waiting} waiting</Badge>}</CardTitle>
            <CardDescription>Shared by all administrators. The newest message is first.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {chats.error && <p role="alert" className="text-sm text-destructive">The conversations could not be loaded. Reload to try again.</p>}
            {chats.data && !chats.data.length && <p className="text-sm text-muted-foreground">No one has used Contact us yet. New chats appear here and in your notifications.</p>}
            {(chats.data ?? []).map((chat) => (
              <button key={chat.id} type="button" onClick={() => setSelected(chat.id)} aria-pressed={selected === chat.id}
                className={`w-full rounded-md border p-3 text-left transition-colors ${selected === chat.id ? "border-primary bg-accent" : "border-border hover:bg-muted"}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="truncate text-sm font-medium">{chat.visitor_name}</span>
                  {chat.status === "closed" ? <Badge variant="secondary">Closed</Badge> : chat.last_sender === "visitor" ? <Badge>Waiting</Badge> : <Badge variant="outline">Replied</Badge>}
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
                    <CardDescription className="break-all">{current.visitor_email} · started {when(current.created_at)}</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate(current.status === "closed" ? "open" : "closed")}>
                    {current.status === "closed" ? "Reopen" : "Close chat"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="max-h-[55vh] min-h-[200px] space-y-3 overflow-y-auto rounded-md border border-border bg-muted/40 p-3">
                  {thread.error && <p role="alert" className="text-sm text-destructive">The messages could not be loaded.</p>}
                  {(thread.data ?? []).map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.sender === "admin" ? "items-end" : "items-start"}`}>
                      <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${m.sender === "admin" ? "bg-primary text-primary-foreground" : "border border-border bg-card text-card-foreground"}`}>{m.body}</div>
                      <span className="mt-0.5 text-[11px] text-muted-foreground">{m.sender === "admin" ? m.admin_name || "Administrator" : current.visitor_name} · {when(m.created_at)}</span>
                    </div>
                  ))}
                  <div ref={end} />
                </div>
                {current.status === "closed" ? (
                  <p className="text-sm text-muted-foreground">This conversation is closed. Reopen it to reply.</p>
                ) : (
                  <form className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" onSubmit={(event) => { event.preventDefault(); reply.mutate(); }}>
                    <Textarea aria-label="Your reply" rows={2} maxLength={MESSAGE_MAX} value={draft} placeholder="Write a reply" onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); reply.mutate(); } }} />
                    <Button type="submit" disabled={reply.isPending || !draft.trim()}><Send className="mr-2 h-4 w-4" />Send</Button>
                  </form>
                )}
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
