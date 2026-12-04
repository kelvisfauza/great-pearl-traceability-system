import { it } from 'node:test';
import assert from 'node:assert/strict';
import { hasOperationalReportsAccess, OPERATIONAL_REPORTS_PERMISSION } from './operationalReports';

it('the operational grant opens operational reports', () => {
  assert.equal(hasOperationalReportsAccess(['Store Management', OPERATIONAL_REPORTS_PERMISSION]), true);
});
it('general Reports or Finance does not count as the operational grant', () => {
  assert.equal(hasOperationalReportsAccess(['Reports', 'Finance']), false);
  assert.equal(hasOperationalReportsAccess(null), false);
});
it('the operational grant is not the general Reports permission', () => {
  assert.notEqual(OPERATIONAL_REPORTS_PERMISSION, 'Reports');
});
