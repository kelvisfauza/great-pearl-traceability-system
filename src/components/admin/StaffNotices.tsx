import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Megaphone, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { NOTICE_MAX, SAVED_NOTICES_MAX, STANDARD_NOTICES, fillNotice, noticeBlanks, noticeParts, noticeProblem, readSavedNotices, type StaffNotice } from "@/lib/staffNotices";

type Audience = "everyone" | "departments" | "people";
interface Staff { name: string; email: string; department: string; phone: string | null }

const SETTING = "staff_notice_templates";
const OWN: StaffNotice = { id: "own", label: "Write my own", message: "Dear {name}, " };

export default function StaffNotices() {
  const qc = useQueryClient();
  const { employee } = useAuth();
  const [noticeId, setNoticeId] = useState(STANDARD_NOTICES[0]!.id);
  const [message, setMessage] = useState(STANDARD_NOTICES[0]!.message);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [audience, setAudience] = useState<Audience>("everyone");
  const [departments, setDepartments] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [saveLabel, setSaveLabel] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState<"test" | "all" | null>(null);

  const staff = useQuery({
    queryKey: ["staff-notice-staff"],
    queryFn: async (): Promise<Staff[]> => {
      const { data, error } = await supabase.from("employees").select("name, email, department, phone, disabled").eq("status", "Active").order("name").limit(2000);
      if (error) throw error;
      return (data ?? []).filter((row) => row.disabled !== true && row.email).map((row) => ({ name: row.name ?? row.email, email: String(row.email).toLowerCase(), department: row.department ?? "", phone: row.phone }));
    },
  });
  const savedNotices = useQuery({
    queryKey: ["staff-notice-saved"],
    queryFn: async () => {
      const { data, error } = await (supabase.from("system_settings" as any) as any).select("setting_value").eq("setting_key", SETTING).maybeSingle();
      if (error) throw error;
      return readSavedNotices(data?.setting_value);
    },
  });
  const storeNotices = useMutation({
    mutationFn: async (items: StaffNotice[]) => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await (supabase.from("system_settings" as any) as any)
        .upsert({ setting_key: SETTING, setting_value: { items: items.map(({ label, message: text }) => ({ label, message: text })) }, updated_at: new Date().toISOString(), updated_by: u.user?.id }, { onConflict: "setting_key" })
        .select("setting_key");
      if (error) throw error;
      if (!data?.length) throw new Error("You do not have permission to save notices.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff-notice-saved"] }),
  });

  const notices = useMemo(() => [...STANDARD_NOTICES, ...(savedNotices.data ?? []), OWN], [savedNotices.data]);
  const everyone = staff.data ?? [];
  const departmentNames = useMemo(() => [...new Set(everyone.map((person) => person.department).filter(Boolean))].sort(), [everyone]);
  const recipients = audience === "everyone" ? everyone : audience === "departments" ? everyone.filter((person) => departments.includes(person.department)) : everyone.filter((person) => people.includes(person.email));
  const withPhone = recipients.filter((person) => person.phone);
  const blanks = noticeBlanks(message);
  const filled = fillNotice(message, answers);
  const problem = noticeProblem(filled) ?? (recipients.length === 0 ? "Choose who gets the notice." : withPhone.length === 0 ? "None of the chosen people has a phone number saved." : null);
  const parts = noticeParts(filled);
  const example = filled.replaceAll("{name}", withPhone[0]?.name ?? "Denis");
  const shown = everyone.filter((person) => !search.trim() || `${person.name} ${person.department}`.toLowerCase().includes(search.trim().toLowerCase()));

  const pick = (id: string) => {
    const notice = notices.find((entry) => entry.id === id);
    if (!notice) return;
    setNoticeId(id);
    setMessage(notice.message);
    setAnswers({});
  };
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]);

  const send = async (test: boolean) => {
    if (test && !employee?.phone) {
      toast.error("Your own phone number is not saved, so a test cannot be sent.");
      return;
    }
    setSending(test ? "test" : "all");
    try {
      const { data, error } = await supabase.functions.invoke("send-broadcast", {
        body: {
          audience: "employees",
          sendSms: true,
          sendEmail: false,
          subject: `Staff notice: ${notices.find((entry) => entry.id === noticeId)?.label ?? "notice"}`.slice(0, 150),
          message: filled.trim(),
          primaryOnly: true,
          ...(test ? { testPhone: employee?.phone ?? "" } : audience === "departments" ? { departments } : audience === "people" ? { staffEmails: people } : {}),
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "The notice could not be sent.");
      const failed = Number(data.smsFailed ?? 0);
      if (test) toast.success("A test was sent to your own phone.");
      else if (failed > 0) toast.warning(`Sent to ${data.smsSent} of ${data.smsRecipients} people. ${failed} were not sent; repeats of the same notice within 20 hours are stopped.`);
      else toast.success(`Notice sent to ${data.smsSent} ${data.smsSent === 1 ? "person" : "people"}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The notice could not be sent.");
    } finally {
      setSending(null);
      setConfirm(false);
    }
  };

  const saveAsStandard = async () => {
    const label = saveLabel.trim();
    const current = savedNotices.data ?? [];
    if (label.length < 2) {
      toast.error("Give the notice a short name.");
      return;
    }
    if ([...STANDARD_NOTICES, ...current].some((entry) => entry.label.toLowerCase() === label.toLowerCase())) {
      toast.error("A notice with that name already exists.");
      return;
    }
    if (current.length >= SAVED_NOTICES_MAX) {
      toast.error(`You can keep up to ${SAVED_NOTICES_MAX} saved notices.`);
      return;
    }
    try {
      await storeNotices.mutateAsync([...current, { id: `saved:${label}`, label, message: message.trim(), saved: true }]);
      setSaveLabel("");
      setNoticeId(`saved:${label}`);
      toast.success("Saved as a standard notice");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The notice could not be saved.");
    }
  };
  const removeSaved = async (id: string) => {
    try {
      await storeNotices.mutateAsync((savedNotices.data ?? []).filter((entry) => entry.id !== id));
      pick(STANDARD_NOTICES[0]!.id);
      toast.success("Saved notice removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The notice could not be removed.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-primary" />
          Staff notices
        </CardTitle>
        <CardDescription>
          Send a standard text to all staff, a department or chosen people. Each person gets one text on their main number, with their own name. The same notice is not sent to the same person twice within 20 hours.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="notice-pick">Notice</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={noticeId} onValueChange={pick}>
              <SelectTrigger id="notice-pick" className="w-full max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {notices.map((notice) => <SelectItem key={notice.id} value={notice.id}>{notice.label}{notice.saved ? " (saved)" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            {noticeId.startsWith("saved:") ? (
              <Button variant="outline" size="sm" onClick={() => removeSaved(noticeId)} disabled={storeNotices.isPending}>
                <Trash2 className="mr-1 h-4 w-4" /> Remove saved notice
              </Button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="notice-words">Wording</Label>
          <Textarea id="notice-words" rows={4} maxLength={NOTICE_MAX} value={message} onChange={(event) => setMessage(event.target.value)} />
          <p className="text-xs text-muted-foreground">{"{name}"} becomes each person's name. Words in [square brackets] are blanks to fill in below.</p>
        </div>

        {blanks.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {blanks.map((blank) => (
              <div key={blank} className="space-y-1">
                <Label htmlFor={`blank-${blank}`} className="capitalize">{blank}</Label>
                <Input id={`blank-${blank}`} value={answers[blank] ?? ""} maxLength={80} onChange={(event) => setAnswers((current) => ({ ...current, [blank]: event.target.value }))} />
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-3">
          <Label className="text-base font-semibold">Who gets it</Label>
          <RadioGroup value={audience} onValueChange={(value) => setAudience(value as Audience)} className="grid gap-2 sm:grid-cols-3">
            {([["everyone", "All staff"], ["departments", "Departments"], ["people", "Chosen people"]] as const).map(([value, label]) => (
              <div key={value} className="flex items-center gap-2 rounded-lg border p-3">
                <RadioGroupItem value={value} id={`aud-${value}`} />
                <Label htmlFor={`aud-${value}`} className="flex-1 cursor-pointer">{label}</Label>
              </div>
            ))}
          </RadioGroup>
          {staff.isLoading ? (
            <p className="flex items-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading staff…</p>
          ) : staff.isError ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">The staff list could not be read.</p>
              <Button variant="outline" size="sm" onClick={() => staff.refetch()}>Try again</Button>
            </div>
          ) : audience === "departments" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {departmentNames.map((name) => (
                <label key={name} className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm">
                  <Checkbox checked={departments.includes(name)} onCheckedChange={() => setDepartments((current) => toggle(current, name))} />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{everyone.filter((person) => person.department === name).length}</span>
                </label>
              ))}
            </div>
          ) : audience === "people" ? (
            <div className="space-y-2">
              <Input aria-label="Search staff" placeholder="Search by name or department" value={search} onChange={(event) => setSearch(event.target.value)} />
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border p-2">
                {shown.map((person) => (
                  <label key={person.email} className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm hover:bg-muted">
                    <Checkbox checked={people.includes(person.email)} onCheckedChange={() => setPeople((current) => toggle(current, person.email))} />
                    <span className="min-w-0 flex-1 truncate">{person.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{person.phone ? person.department : "no phone"}</span>
                  </label>
                ))}
                {shown.length === 0 ? <p className="p-2 text-sm text-muted-foreground">No staff match that search.</p> : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="rounded-lg border bg-muted/40 p-4" data-testid="notice-preview">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What one person receives</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{example}</p>
          <p className="mt-3 text-sm text-muted-foreground">
            {problem ?? `${withPhone.length} ${withPhone.length === 1 ? "person" : "people"} will get it${parts > 1 ? `, each counted as ${parts} texts` : ""}${recipients.length > withPhone.length ? `; ${recipients.length - withPhone.length} have no phone number saved` : ""}.`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setConfirm(true)} disabled={!!problem || sending !== null}>
            <Send className="mr-2 h-4 w-4" /> Send notice
          </Button>
          <Button variant="outline" onClick={() => send(true)} disabled={!!noticeProblem(filled) || sending !== null}>
            {sending === "test" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Send a test to my phone
          </Button>
        </div>

        <div className="space-y-2 border-t pt-4">
          <Label htmlFor="notice-save">Keep this wording as a standard notice</Label>
          <div className="flex flex-wrap gap-2">
            <Input id="notice-save" className="max-w-xs" placeholder="Name, for example Stock take" maxLength={60} value={saveLabel} onChange={(event) => setSaveLabel(event.target.value)} />
            <Button variant="outline" onClick={saveAsStandard} disabled={storeNotices.isPending || message.trim().length < 10}>Save notice</Button>
          </div>
          <p className="text-xs text-muted-foreground">Saved notices keep their blanks, so you fill them in fresh each time.</p>
        </div>
      </CardContent>

      <AlertDialog open={confirm} onOpenChange={(open) => !sending && setConfirm(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this notice to {withPhone.length} {withPhone.length === 1 ? "person" : "people"}?</AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-wrap">{example}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={sending !== null} onClick={(event) => { event.preventDefault(); void send(false); }}>
              {sending === "all" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Send now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
