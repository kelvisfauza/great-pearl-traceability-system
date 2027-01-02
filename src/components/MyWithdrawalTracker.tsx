import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, CircleDot, PauseCircle, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { isWithdrawalRequest } from "@/lib/withdrawalApprovalRules";
import { withdrawalInProgress, withdrawalProgress, type StepState } from "@/lib/withdrawalProgress";

const RECENT_DAYS = 14;
const COLUMNS =
  "id, type, status, amount, created_at, details, admin_approved_at, admin_approved_by, admin_approved_2_at, admin_approved_2_by, requires_three_approvals, finance_approved_at, finance_approved_by, payout_status, payout_provider, payout_completed_at, rejection_reason, rejection_comments, disbursement_method";

const stepIcon = (state: StepState) =>
  state === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : state === "now" ? <CircleDot className="h-4 w-4 shrink-0 text-primary" /> : state === "stopped" ? <XCircle className="h-4 w-4 shrink-0 text-destructive" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />;

/** The signed-in person's own withdrawal requests and the stage each has reached; read-only. */
export function MyWithdrawalTracker({ email }: { email: string | null | undefined }) {
  const requests = useQuery({
    queryKey: ["my-withdrawal-tracker", email],
    enabled: !!email,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase.from("approval_requests") as any)
        .select(COLUMNS)
        .ilike("requestedby", String(email).replace(/[\\%_]/g, "\\$&"))
        .ilike("type", "%withdraw%")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      const since = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
      return ((data ?? []) as any[])
        .filter((row) => isWithdrawalRequest(row.type, row.details))
        .map((row) => ({ row, progress: withdrawalProgress(row) }))
        .filter(({ row, progress }) => withdrawalInProgress(progress) || new Date(row.created_at).getTime() >= since)
        .sort((a, b) => Number(withdrawalInProgress(b.progress)) - Number(withdrawalInProgress(a.progress)))
        .slice(0, 5);
    },
  });
  const pause = useQuery({
    queryKey: ["finance-switch-status"],
    enabled: !!email,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("finance_switch_status");
      if (error) throw error;
      return (data ?? {}) as { paused?: boolean; until?: string | null };
    },
  });

  const items = requests.data ?? [];
  if (!pause.data?.paused && !items.length && !requests.error) return null;
  return (
    <div className="space-y-3">
      {pause.data?.paused && (
        <div role="status" className="flex items-start gap-2 rounded-md border border-border bg-muted p-3 text-sm">
          <PauseCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="min-w-0">
            New withdrawals are paused for a short while because an earlier payment is still being completed.
            {pause.data.until ? ` This ends by ${new Date(pause.data.until).toLocaleString()} at the latest.` : ""}
          </p>
        </div>
      )}
      {requests.error && <p role="alert" className="text-sm text-destructive">Your withdrawal requests could not be loaded. Close and open this again.</p>}
      {items.length > 0 && <p className="text-sm font-medium">Your withdrawals</p>}
      {items.map(({ row, progress }) => (
        <div key={row.id} className="space-y-2 rounded-md border border-border p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">{progress.headline}</p>
              {progress.detail && <p className="text-xs text-muted-foreground">{progress.detail}</p>}
            </div>
            <Badge variant={progress.state === "paid" ? "default" : progress.state === "stopped" ? "destructive" : "secondary"} className="shrink-0">
              UGX {Number(row.amount || 0).toLocaleString()}
            </Badge>
          </div>
          <ol className="space-y-1">
            {progress.steps.map((step) => (
              <li key={step.label} className="flex items-start gap-2 text-xs">
                {stepIcon(step.state)}
                <span className={`min-w-0 ${step.state === "later" ? "text-muted-foreground" : ""}`}>
                  {step.label}
                  {step.note ? <span className="text-muted-foreground"> · {step.note}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
