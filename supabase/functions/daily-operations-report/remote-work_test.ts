import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { remoteWorkerSummary, type RemoteWorker } from './remote-work.ts';
const worker: RemoteWorker = { id: 'fixture', name: 'Fixture worker', department: 'Finance', on_leave: false, suspended: false, sign_ins: 1, first_sign_in: '2026-12-02T06:00:00Z', actions: [{ type: 'page_visit', count: 5 }], reports: [] };
Deno.test('each working employee without a written report is marked missing even after sign-in', () => {
  assertEquals(remoteWorkerSummary(worker).status, 'Daily report missing');
});
Deno.test('approved leave exempts daily reporting', () => {
  assertEquals(remoteWorkerSummary({ ...worker, on_leave: true }).status, 'Approved leave — report not required');
});
Deno.test('suspension exempts daily reporting', () => {
  assertEquals(remoteWorkerSummary({ ...worker, suspended: true }).status, 'Suspended — report not required');
});
Deno.test('page visits stay distinct from submitted work', () => {
  assertEquals(remoteWorkerSummary(worker).activity, 'page visit: 5');
  assertEquals(remoteWorkerSummary(worker).work, 'No written work report');
});
Deno.test('submitted work includes outcomes blockers and next steps', () => {
  const result = remoteWorkerSummary({ ...worker, reports: [{ submitted_at: '2026-12-02T15:00:00Z', data: { work_completed: 'Reconciled accounts', work_outcomes: 'Two records matched', work_blockers: 'None', work_next_steps: 'Review pending items' } }] });
  assertEquals(result.status, 'Submitted (1)');
  assertStringIncludes(result.work, 'Two records matched');
  assertStringIncludes(result.work, 'Review pending items');
});