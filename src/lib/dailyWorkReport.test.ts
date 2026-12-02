import { it } from 'node:test';
import assert from 'node:assert/strict';
import { kampalaReportDate, missingDailyWorkFields } from './dailyWorkReport';

it('daily reporting follows Kampala midnight', () => {
  assert.equal(kampalaReportDate(new Date('2026-12-02T21:00:00Z')), '2026-12-03');
  assert.equal(kampalaReportDate(new Date('2026-12-02T20:59:59Z')), '2026-12-02');
});
it('daily reports require completed work, outcomes, blockers and next steps', () => {
  assert.deepEqual(missingDailyWorkFields({}).map(x => x.id), ['work_completed', 'work_outcomes', 'work_blockers', 'work_next_steps']);
  assert.equal(missingDailyWorkFields({ work_completed: 'Balanced accounts', work_outcomes: 'Reconciled 2 records', work_blockers: 'None', work_next_steps: 'Review outstanding items' }).length, 0);
  assert.equal(missingDailyWorkFields({ work_completed: ' ', work_outcomes: 'Done', work_blockers: 'None', work_next_steps: 'Review' }).length, 1);
});