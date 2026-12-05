import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { personalReport, mondayOf, type Source, type Staff } from './report.ts';
const staff: Staff = { id: 'test', name: 'Test employee', email: 'test@example.com', department: 'Store', join_date: null };
const written = { submitted_at: '2026-12-02T15:00:00Z', data: { work_completed: 'Saved deliveries', work_outcomes: 'Records balanced', work_blockers: 'None', work_next_steps: 'Review next batch' } };
function source(): Source {
  return { week_start: '2026-11-30', week_end: '2026-12-06', generated_at: '2026-12-07T06:00:00Z', staff: [staff], days: ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map(date => ({ date, holiday: false, workers: [{ id: staff.id, on_leave: false, suspended: false, sign_ins: 1, actions: [{ type: 'page_visit', count: 5 }], reports: [written] }] })), tasks: [{ id: 'task', employee_id: staff.id, title: 'Reconcile records', details: null, due_date: '2026-12-04', status: 'done', completion_note: 'Matched', completed_at: '2026-12-04T10:00:00Z', created_at: '2026-12-02T06:00:00Z' }] };
}
Deno.test('full completion and complete reporting score exactly 100 percent', () => {
  assertEquals(personalReport(source(), staff).score, 100);
});
Deno.test('proposed 60 percent task and 40 percent reporting weights are concrete', () => {
  const s = source(); s.tasks[0].status = 'pending';
  assertEquals(personalReport(s, staff).score, 40);
  s.tasks[0].status = 'done'; s.days.forEach(d => d.workers[0].reports = []);
  assertEquals(personalReport(s, staff).score, 60);
});
Deno.test('missing reports and tasks produce zero rather than free points', () => {
  const s = source(); s.tasks[0].status = 'pending'; s.days.forEach(d => d.workers[0].reports = []);
  assertEquals(personalReport(s, staff).score, 0);
});
Deno.test('unassigned tasks are excluded with reporting-only evidence coverage', () => {
  const s = source(); s.tasks = [];
  const r = personalReport(s, staff);
  assertEquals(r.score, 100); assertEquals(r.coverage, 40);
});
Deno.test('no assessable categories means not rated, not 100 or zero', () => {
  const s = source(); s.tasks = []; s.days.forEach(d => d.workers[0].on_leave = true);
  assertEquals(personalReport(s, staff).score, null);
});
Deno.test('approved leave excludes both required reporting and due tasks', () => {
  const s = source(); s.days[2].workers[0].on_leave = true; s.tasks[0].status = 'pending';
  const r = personalReport(s, staff);
  assertEquals(r.requiredDays, 3); assertEquals(r.taskCount, 0); assertEquals(r.score, 100);
});
Deno.test('holiday and suspension reporting exemptions are respected', () => {
  const s = source(); s.days[0].holiday = true; s.days[1].workers[0].suspended = true;
  assertEquals(personalReport(s, staff).requiredDays, 2);
});
Deno.test('today is open and future due tasks cannot lower the current score', () => {
  const s = source(); s.generated_at = '2026-12-04T07:00:00Z'; s.tasks[0].status = 'pending';
  const r = personalReport(s, staff);
  assertEquals(r.requiredDays, 2); assertEquals(r.taskCount, 0); assertEquals(r.score, 100);
});
Deno.test('repeated reports for one day cannot exceed the 100 percent cap', () => {
  const s = source(); s.days[0].workers[0].reports = [written, written, written];
  assertEquals(personalReport(s, staff).submittedDays, 4); assertEquals(personalReport(s, staff).score, 100);
});
Deno.test('actions and sign-ins earn no score', () => {
  const s = source(); const initial = personalReport(s, staff).score;
  s.days.forEach(d => { d.workers[0].sign_ins = 1000; d.workers[0].actions[0].count = 50000; });
  assertEquals(personalReport(s, staff).score, initial);
});
Deno.test('completion after the weekly cutoff does not count for that week', () => {
  const s = source(); s.tasks[0].completed_at = '2026-12-07T01:00:00Z';
  assertEquals(personalReport(s, staff).completedTasks, 0);
});
Deno.test('pre-employment days are not required', () => {
  const r = personalReport(source(), { ...staff, join_date: '2026-12-04T00:00:00Z' });
  assertEquals(r.requiredDays, 2);
});
Deno.test('incomplete narrative is not counted as a complete report', () => {
  const s = source(); s.days[0].workers[0].reports = [{ ...written, data: { work_completed: 'One task' } }];
  assertEquals(personalReport(s, staff).submittedDays, 3);
});
Deno.test('reports remain private to the selected employee', () => {
  const s = source(); s.staff.push({ ...staff, id: 'other', name: 'Other employee' });
  s.tasks.push({ ...s.tasks[0], id: 'other-task', employee_id: 'other', title: 'Private other task' });
  assert(!personalReport(s, staff).text.includes('Private other task'));
});
Deno.test('Uganda Sunday evening and Monday rollover select the correct Monday', () => {
  assertEquals(mondayOf('2026-12-06'), '2026-11-30');
  assertEquals(mondayOf('2026-12-07'), '2026-12-07');
});