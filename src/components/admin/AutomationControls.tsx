import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Link } from "@/lib/router-compat";
import { CalendarOff, ShieldAlert, Utensils, Wallet } from "lucide-react";
import { AUTOMATION_BOUNDS, AUTOMATION_DEFAULTS, useAutomationControls, type AutomationKey, type AutomationNumberKey } from "@/hooks/useAutomationControls";

type Field = { key: AutomationNumberKey; label: string; help: string; unit: string; step?: number };

const WITHDRAWAL_FIELDS: Field[] = [
  { key: "withdrawal_limit", label: "Automatic limit", unit: "UGX", help: "Withdrawals up to and including this amount can be paid automatically. The service charge is not counted; higher amounts follow normal approval." },
  { key: "salary_percent", label: "Share of a paid salary", unit: "%", help: "After a salary is paid into the wallet, this share of it can be sent to the phone without approval, even above the automatic limit. Counted across the month until the next salary." },
  { key: "work_days", label: "Must have worked within", unit: "days", help: "Staff with no sign-in or clock-in in this many days go to normal approval." },
  { key: "max_per_day", label: "Automatic withdrawals per person per day", unit: "per day", help: "Only automatic approvals count. Admin-approved withdrawals do not use this allowance; extra automatic withdrawals go to normal approval." },
  { key: "source_days", label: "Check money received in the last", unit: "days", help: "Money from fellow employees in this period is always rejected; recent points or rewards go to normal approval." },
];
const MEAL_FIELDS: Field[] = [
  { key: "meal_limit", label: "Automatic limit", unit: "UGX", help: "Meal plans up to this amount (including the charge) can be approved automatically." },
  { key: "meal_usual_multiplier", label: "Unusual amount check", unit: "× usual", step: 0.1, help: "Meal plans above this many times the usual amount are left for Finance." },
];

const Section = ({ icon: Icon, title, desc, toggle, fields, extra }: { icon: any; title: string; desc: string; toggle: AutomationKey; fields: Field[]; extra?: { key: AutomationKey; label: string; help: string } }) => {
  const { data, save } = useAutomationControls();
  const { toast } = useToast();
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setDraft(Object.fromEntries(fields.map(f => [f.key, String(data[f.key])]))); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const errors = Object.fromEntries(fields.map(f => {
    const n = Number(draft[f.key]); const [lo, hi] = AUTOMATION_BOUNDS[f.key];
    return [f.key, !Number.isFinite(n) || n < lo || n > hi ? `Enter ${lo.toLocaleString()} – ${hi.toLocaleString()}` : (f.step ? "" : !Number.isInteger(n) ? "Whole numbers only" : "")];
  }));
  const dirty = !!data && fields.some(f => Number(draft[f.key]) !== data[f.key]);
  const invalid = Object.values(errors).some(Boolean);
  const done = (msg: string) => ({ onSuccess: () => toast({ title: msg }), onError: (e: any) => toast({ title: "Could not save", description: e?.message, variant: "destructive" as const }) });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg"><Icon className="h-5 w-5" />{title}
              {data && <Badge variant={data[toggle] ? "default" : "secondary"}>{data[toggle] ? "ON" : "OFF"}</Badge>}</CardTitle>
            <CardDescription>{desc}</CardDescription>
          </div>
          <Switch checked={!!data?.[toggle]} disabled={!data || save.isPending} aria-label={title}
            onCheckedChange={(on) => save.mutate({ [toggle]: on } as any, done(`${title} turned ${on ? "ON" : "OFF"}`))} />
        </div>
      </CardHeader>
      {fields.length > 0 && <CardContent className="space-y-4">
        {extra && <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-md border p-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium">{extra.label} {data && <Badge variant={data[extra.key] ? "default" : "secondary"}>{data[extra.key] ? "ON" : "OFF"}</Badge>}</p>
            <p className="text-xs text-muted-foreground">{extra.help}</p>
          </div>
          <Switch checked={!!data?.[extra.key]} disabled={!data || save.isPending} aria-label={extra.label}
            onCheckedChange={(on) => save.mutate({ [extra.key]: on } as any, done(`${extra.label} turned ${on ? "ON" : "OFF"}`))} />
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(f => (
            <div key={f.key} className="space-y-1">
              <Label htmlFor={f.key}>{f.label} <span className="text-muted-foreground font-normal">({f.unit})</span></Label>
              <Input id={f.key} type="number" inputMode="decimal" step={f.step ?? 1} value={draft[f.key] ?? ""} disabled={!data}
                onChange={(e) => setDraft(d => ({ ...d, [f.key]: e.target.value }))} aria-invalid={!!errors[f.key]} />
              <p className={`text-xs ${errors[f.key] ? "text-destructive" : "text-muted-foreground"}`}>{errors[f.key] || f.help}</p>
              <p className="text-xs text-muted-foreground">Default: {AUTOMATION_DEFAULTS[f.key].toLocaleString()}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!dirty || invalid || save.isPending} onClick={() => save.mutate(Object.fromEntries(fields.map(f => [f.key, Number(draft[f.key])])) as any, done(`${title}: limits saved`))}>Save limits</Button>
          <Button variant="outline" disabled={!dirty} onClick={() => data && setDraft(Object.fromEntries(fields.map(f => [f.key, String(data[f.key])])))}>Undo changes</Button>
          <Button variant="ghost" disabled={save.isPending} onClick={() => save.mutate(Object.fromEntries(fields.map(f => [f.key, AUTOMATION_DEFAULTS[f.key]])) as any, done(`${title}: defaults restored`))}>Restore defaults</Button>
        </div>
      </CardContent>}
    </Card>
  );
};

const AutomationControls = () => {
  const { data, error } = useAutomationControls();
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">Settings could not be loaded. Reload to try again.</p>}
      <Section icon={Wallet} toggle="withdrawal_auto" fields={WITHDRAWAL_FIELDS} extra={{ key: "salary_auto", label: "Salary withdrawals without approval", help: "Lets staff send the set share of a salary already paid into their wallet to their phone without approval. All the other checks still apply. When OFF, only the automatic limit applies." }} title="Automatic mobile money withdrawals"
        desc="Pays small mobile money withdrawals without approval after the system checks the wallet, source of money, work activity, leave, suspension and GosentePay balance. When OFF, every withdrawal follows normal Admin and Finance approval." />
      <Section icon={ShieldAlert} toggle="finance_switch" fields={[]} title="Finance switch for stuck payouts"
        desc="When GosentePay or Yo Payments refuses a withdrawal payout because the payout account has no money or is not allowed, new withdrawal requests from everyone are refused until that payout is paid; the system sends it again once an account has the money and cancels it after 12 hours. Automatic withdrawals go to Yo Payments when GosentePay is short, and one administrator is texted to approve there. A payment with an unclear answer is never sent again. When OFF, a refused payout waits for Finance and other staff can still ask." />
      <Section icon={Utensils} toggle="meal_auto" fields={MEAL_FIELDS} title="Automatic meal plan Finance approval"
        desc="After Admin approves, the first itemised mobile money meal plan each day is approved and paid by the system. When OFF, Finance approves every meal plan by hand." />
      <Section icon={CalendarOff} toggle="outlook_ooo" fields={[]} title="Outlook out-of-office on leave approval"
        desc="Shows the option to set an Outlook out-of-office reply when approving leave. When OFF, the option is hidden." />
      {data?.yo_approvers?.length ? <p className="text-xs text-muted-foreground">Approval texts for Yo Payments go in turn to: {data.yo_approvers.join(", ")}.</p> : null}
      {data?.changed_by && <p className="text-xs text-muted-foreground">Last changed by {data.changed_by}{data.changed_at ? ` on ${new Date(data.changed_at).toLocaleString()}` : ""}</p>}
      <Card>
        <CardHeader><CardTitle className="text-base">Other recent features</CardTitle><CardDescription>These have no settings; open them here.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[["/admin/microsoft-365", "Microsoft 365 staff, devices & notices"], ["/admin/leave-requests", "Leave requests"], ["/admin/treasury", "Treasury pool"]].map(([to, l]) => <Button key={to} asChild variant="outline" size="sm"><Link to={to!}>{l}</Link></Button>)}
        </CardContent>
      </Card>
    </div>
  );
};
export default AutomationControls;
