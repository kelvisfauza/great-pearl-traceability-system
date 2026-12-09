import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Row = { id: string; created_at: string; recipient_phone: string; message_type: string | null; message_preview: string | null; route: string | null;
  rule_decision: string; rule_reason: string | null; ai_importance: string | null; ai_repeat: boolean | null; ai_suggested_route: string | null; ai_reason: string | null; ai_status: string };

const routeLabel: Record<string, string> = { bulksms: "BulkSMS", yoola: "YoolaSMS", none: "Not sent", not_needed: "Not needed" };

export default function MessageChecks() {
  const q = useQuery({ queryKey: ["sms-evaluations"], queryFn: async () => {
    const { data, error } = await (supabase as any).from("sms_evaluations").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw error; return data as Row[];
  }});
  const rows = q.data ?? [];
  const blocked = rows.filter(r => r.rule_decision === "blocked_repeat" || r.rule_decision === "blocked_ai").length;
  const flagged = rows.filter(r => r.ai_status === "done" && (r.ai_repeat || (r.route === "bulksms" && r.ai_suggested_route !== "bulksms"))).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Message checks</CardTitle>
        <p className="text-sm text-muted-foreground">Every outgoing text is checked. Repeats of the same text within 20 hours are blocked (codes always go through). BulkSMS is used only for money messages and company announcements. The AI reviews other messages before they go and stops ones it judges repeated or not needed; codes and money messages always go through.</p>
        <div className="flex gap-2 pt-1"><Badge variant="outline">{rows.length} recent checks</Badge><Badge variant="secondary">{blocked} blocked</Badge><Badge variant="destructive">{flagged} flagged by AI</Badge></div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {q.isError ? <p className="text-sm text-destructive">Couldn't load message checks: {(q.error as any)?.message}</p>
        : q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
        : rows.length === 0 ? <p className="text-sm text-muted-foreground">No messages checked yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left border-b"><th className="p-2">When</th><th>Type</th><th>Message</th><th>Route</th><th>Decision</th><th>AI view</th></tr></thead>
            <tbody>{rows.map(r => {
              const aiFlag = r.ai_status === "done" && (r.ai_repeat || (r.route === "bulksms" && r.ai_suggested_route !== "bulksms"));
              return (
                <tr key={r.id} className={`border-b align-top ${aiFlag ? "bg-destructive/5" : ""}`}>
                  <td className="p-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}</td>
                  <td>{r.message_type}</td>
                  <td className="max-w-xs">{r.message_preview}</td>
                  <td>{routeLabel[r.route ?? ""] ?? r.route}</td>
                  <td>{r.rule_decision === "blocked_ai" ? <Badge variant="destructive">Blocked by AI</Badge> : r.rule_decision === "blocked_repeat" ? <Badge variant="secondary">Blocked repeat</Badge> : <Badge variant="outline">Sent</Badge>}</td>
                  <td className="max-w-xs">{r.ai_status === "done" ? (<>
                    <Badge variant={r.ai_importance === "high" ? "default" : "outline"}>{r.ai_importance}</Badge>{" "}
                    {r.ai_repeat && <Badge variant="destructive">Looks repeated</Badge>}{" "}
                    <span className="text-xs text-muted-foreground">Suggests {routeLabel[r.ai_suggested_route ?? ""] ?? r.ai_suggested_route}. {r.ai_reason}</span></>)
                    : <span className="text-xs text-muted-foreground">{r.ai_status === "skipped" ? "Not reviewed (code or blocked)" : r.ai_status === "failed" ? r.ai_reason : "Reviewing…"}</span>}</td>
                </tr>);
            })}</tbody>
          </table>)}
      </CardContent>
    </Card>
  );
}
