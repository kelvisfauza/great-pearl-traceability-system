import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from '@/lib/router-compat';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { ClipboardList, Trash2 } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import WeeklyPerformanceReports from '@/components/reports/WeeklyPerformanceReports';
import ChristmasGiftAwards from '@/components/ChristmasGiftAwards';

type Task = { id: string; employee_id: string; title: string; details: string | null; due_date: string; status: string; completion_note: string | null; completed_at: string | null };
const today = () => format(new Date(), 'yyyy-MM-dd');
const statusLabel: Record<string, string> = { pending: 'Not started', in_progress: 'In progress', done: 'Done' };

function TaskRow({ task, name, admin, onChanged }: { task: Task; name?: string; admin: boolean; onChanged: () => void }) {
  const { toast } = useToast();
  const [note, setNote] = useState(task.completion_note ?? '');
  const [busy, setBusy] = useState(false);
  const setStatus = async (status: string) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc('update_my_remote_task', { p_task_id: task.id, p_status: status, p_note: note });
    setBusy(false);
    if (error) toast({ title: 'Could not update task', description: error.message, variant: 'destructive' });
    else onChanged();
  };
  const remove = async () => {
    const { error } = await (supabase as any).from('remote_work_tasks').delete().eq('id', task.id);
    if (error) toast({ title: 'Could not remove task', description: error.message, variant: 'destructive' }); else onChanged();
  };
  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {name && <p className="text-xs text-muted-foreground">{name}</p>}
          <p className="font-medium">{task.title}</p>
          {task.details && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{task.details}</p>}
          <p className="text-xs text-muted-foreground mt-1">Due {task.due_date}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={task.status === 'done' ? 'default' : 'secondary'}>{statusLabel[task.status] ?? task.status}</Badge>
          {admin && <Button size="icon" variant="ghost" aria-label="Remove task" onClick={remove}><Trash2 className="h-4 w-4" /></Button>}
        </div>
      </div>
      {admin ? (task.completion_note && <p className="text-sm">Staff note: {task.completion_note}</p>) : (
        <div className="space-y-2">
          <Textarea placeholder="What did you do? (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus('in_progress')}>Working on it</Button>
            <Button size="sm" disabled={busy} onClick={() => setStatus('done')}>Mark done</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkTasks() {
  const { employee, isAdmin } = useAuth();
  const admin = !!isAdmin?.();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || today();
  const [form, setForm] = useState({ who: 'all', title: '', details: '', due: today() });
  const [view, setView] = useState('tasks');

  const staffQ = useQuery({
    queryKey: ['wt-staff'], enabled: admin,
    queryFn: async () => {
      const { data, error } = await supabase.from('employees').select('id,name,department').eq('status', 'Active').neq('disabled', true).order('name');
      if (error) throw error; return data ?? [];
    },
  });
  const tasksQ = useQuery({
    queryKey: ['wt-tasks', admin, date, employee?.id],
    enabled: !!employee,
    queryFn: async () => {
      let q = (supabase as any).from('remote_work_tasks').select('*').order('created_at');
      if (!employee) return [];
      q = admin ? q.eq('due_date', date) : q.eq('employee_id', employee.id).or(`status.neq.done,due_date.gte.${today()}`);
      const { data, error } = await q; if (error) throw error; return (data ?? []) as Task[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['wt-tasks'] });
  const names = Object.fromEntries((staffQ.data ?? []).map((s: any) => [s.id, s.name]));

  const assign = async () => {
    if (!form.title.trim()) return;
    const ids = form.who === 'all' ? (staffQ.data ?? []).map((s: any) => s.id) : [form.who];
    const rows = ids.map((id) => ({ employee_id: id, title: form.title.trim(), details: form.details.trim() || null, due_date: form.due, assigned_by: employee?.email }));
    const { error } = await (supabase as any).from('remote_work_tasks').insert(rows);
    if (error) return toast({ title: 'Could not assign task', description: error.message, variant: 'destructive' });
    toast({ title: `Task given to ${ids.length} ${ids.length === 1 ? 'person' : 'people'}` });
    setForm({ ...form, title: '', details: '' }); refresh();
  return undefined;
};

  const tasks = tasksQ.data ?? [];
  const done = tasks.filter((t) => t.status === 'done').length;

  return (
    <Layout title="Work Tasks" subtitle="Work-from-home tasks for each person">
      <Tabs value={view} onValueChange={setView} className="mb-6 overflow-x-auto"><TabsList><TabsTrigger value="tasks">Work Tasks</TabsTrigger>{admin && <TabsTrigger value="weekly">Weekly Performance</TabsTrigger>}<TabsTrigger value="gifts">Christmas Gifts</TabsTrigger></TabsList></Tabs>
      {view === 'gifts' ? <ChristmasGiftAwards /> : admin && view === 'weekly' ? <div className="max-w-5xl"><WeeklyPerformanceReports /></div> : (
      <div className="space-y-6 max-w-4xl">
        {admin && (
          <Card>
            <CardHeader><CardTitle>Give a task</CardTitle></CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1"><Label>Who</Label>
                <Select value={form.who} onValueChange={(v) => setForm({ ...form, who: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All active staff</SelectItem>
                    {(staffQ.data ?? []).map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name} — {s.department}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label htmlFor="wt-due">Due date</Label><Input id="wt-due" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="wt-title">Task</Label><Input id="wt-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Reconcile November supplier payments" /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="wt-details">Details (optional)</Label><Textarea id="wt-details" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} /></div>
              <div className="md:col-span-2"><Button onClick={assign} disabled={!form.title.trim()}>Give task</Button></div>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" />{admin ? 'Tasks for the day' : 'My tasks'}</CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{done} of {tasks.length} done</Badge>
              {admin && <Input type="date" aria-label="Day" className="w-auto" value={date} onChange={(e) => setParams({ date: e.target.value })} />}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {tasksQ.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {tasksQ.isError && <p className="text-sm text-destructive">Tasks could not be loaded. Please refresh.</p>}
            {!tasksQ.isLoading && !tasksQ.isError && tasks.length === 0 && <p className="text-sm text-muted-foreground">No tasks yet.</p>}
            {tasks.map((t) => <TaskRow key={t.id + t.status} task={t} admin={admin} name={admin ? names[t.employee_id] : undefined} onChanged={refresh} />)}
          </CardContent>
        </Card>
      </div>
      )}
    </Layout>
  );
}
