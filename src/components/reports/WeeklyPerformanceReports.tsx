import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Eye, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { PersonalReport } from '../../../supabase/functions/weekly-performance-report/report';

type Preview = { ok: boolean; error?: string; reports: PersonalReport[]; prepared: boolean; missingEmail?: string[] };
function currentMonday() {
  const now = new Date(Date.now() + 3 * 3600000);
  now.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  return now.toISOString().slice(0, 10);
}
export default function WeeklyPerformanceReports() {
  const [week, setWeek] = useState(currentMonday);
  const [selected, setSelected] = useState<PersonalReport | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedWeek, setSavedWeek] = useState<string | null>(null);
  const { toast } = useToast();
  const reportsQ = useQuery({
    queryKey: ['weekly-performance-preview', week],
    enabled: !!week,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('weekly-performance-report', { body: { action: 'preview', weekStart: week } });
      if (error) throw new Error(error.message);
      if (!data?.ok) throw new Error(data?.error || 'Weekly reports could not be loaded');
      return data as Preview;
    },
    retry: false,
  });
  const save = async () => {
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('weekly-performance-report', { body: { action: 'prepare', weekStart: week } });
      if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Drafts could not be saved');
      setSavedWeek(week);
      toast({ title: 'Drafts saved for review — no emails sent', description: data.missingEmail?.length ? `${data.missingEmail.join(', ')}: no saved email address.` : 'Existing saved drafts were preserved.' });
    } catch (error) { toast({ title: 'Could not save drafts', description: error instanceof Error ? error.message : 'Please try again', variant: 'destructive' }); }
    finally { setSaving(false); }
  };
  const reports = reportsQ.data?.reports ?? [];
  return <section className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
      <div><h2 className="font-display text-2xl flex items-center gap-2"><BarChart3 className="h-5 w-5 text-primary" />Weekly performance</h2><p className="text-sm text-muted-foreground mt-1">Personal reports · Monday–Sunday · Uganda time</p></div>
      <Badge variant="outline" className="gap-1"><ShieldCheck className="h-3.5 w-3.5" />Review only · sending disabled</Badge>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1"><Label htmlFor="performance-week">Week beginning (Monday)</Label><Input id="performance-week" type="date" value={week} max={currentMonday()} onChange={e => { setWeek(e.target.value); setSelected(null); }} className="w-48" /></div>
      <Button variant="outline" size="icon" aria-label="Refresh weekly reports" title="Refresh weekly reports" disabled={reportsQ.isFetching} onClick={() => reportsQ.refetch()}><RefreshCw className={`h-4 w-4 ${reportsQ.isFetching ? 'animate-spin' : ''}`} /></Button>
      <Button variant="outline" disabled={saving || !reports.length || reportsQ.isFetching} onClick={save}><Save className="mr-2 h-4 w-4" />{saving ? 'Saving…' : savedWeek === week ? 'Drafts saved' : 'Save drafts for review'}</Button>
    </div>
    <div className="border-l-4 border-primary bg-muted/40 px-4 py-3 text-sm space-y-1"><p className="font-medium">Proposed score: task completion 60% · daily-report consistency 40%</p><p className="text-muted-foreground">Missing categories are excluded and labelled; approved absences and open days are not penalized. Sign-ins and clicks earn no points. These are provisional recorded-completion scores, not verified work-quality ratings.</p></div>
    {reportsQ.isLoading && <p className="text-muted-foreground">Preparing weekly reviews…</p>}
    {reportsQ.error && <p role="alert" className="text-destructive">{reportsQ.error instanceof Error ? reportsQ.error.message : 'Weekly reports could not be loaded'}</p>}
    {!reportsQ.isLoading && !reportsQ.error && !reports.length && <p className="text-muted-foreground">No eligible staff records for this period.</p>}
    {!!reports.length && <div className="overflow-x-auto border-y"><table className="w-full text-sm"><thead className="bg-muted/50 text-muted-foreground"><tr className="text-left"><th className="p-3">Staff member</th><th className="p-3">Score</th><th className="p-3">Daily reports</th><th className="p-3">Tasks</th><th className="p-3 text-right">Review</th></tr></thead><tbody>{reports.map(r => <tr key={r.staff.id} className="border-t">
      <td className="p-3 min-w-44"><p className="font-medium">{r.staff.name}</p><p className="text-xs text-muted-foreground">{r.staff.department || 'Unassigned'}</p></td>
      <td className="p-3 min-w-44"><span className="font-semibold text-lg text-primary">{r.score === null ? 'Not rated' : `${r.score}%`}</span><p className="text-xs text-muted-foreground">{r.scoreScope}</p></td>
      <td className="p-3 whitespace-nowrap">{r.requiredDays ? `${r.submittedDays} / ${r.requiredDays}` : 'Not required'}</td><td className="p-3 whitespace-nowrap">{r.taskCount ? `${r.completedTasks} / ${r.taskCount}` : 'Not assessed'}</td>
      <td className="p-3 text-right"><Button size="icon" variant="ghost" aria-label={`Review ${r.staff.name}`} title={`Review ${r.staff.name}`} onClick={() => setSelected(r)}><Eye className="h-4 w-4" /></Button></td>
    </tr>)}</tbody></table></div>}
    <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-w-4xl w-[calc(100%-2rem)] p-4"><DialogHeader><DialogTitle>{selected?.staff.name} · Weekly review</DialogTitle></DialogHeader>{selected && <iframe title={`${selected.staff.name} weekly report preview`} sandbox="" srcDoc={selected.html} className="w-full h-[70dvh] rounded border bg-background" />}</DialogContent></Dialog>
  </section>;
}