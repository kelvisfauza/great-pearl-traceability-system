import { it } from 'node:test';
import assert from 'node:assert/strict';
import { savedCoordinate, loginLocationSnapshot, kampalaLoginTime } from './loginLocations';

it('missing coordinates never become a fabricated location at zero', () => {
  assert.equal(savedCoordinate(null, null), null);
  assert.equal(savedCoordinate('', ''), null);
  assert.equal(savedCoordinate(undefined, 30), null);
});
it('equator and prime-meridian locations remain valid', () => {
  assert.deepEqual(savedCoordinate(0, 30), { lat: 0, lng: 30 });
  assert.deepEqual(loginLocationSnapshot({ latitude: 0, longitude: 30, address: 'Recorded GPS' }), { latitude: 0, longitude: 30, location_address: 'Recorded GPS' });
});
it('invalid ranges are excluded from maps', () => {
  assert.equal(savedCoordinate(91, 30), null);
  assert.equal(savedCoordinate(0, 181), null);
  assert.equal(savedCoordinate('unknown', 30), null);
});
it('a captured sign-in snapshot is not changed by a later GPS update', () => {
  const gps = { latitude: 0.31, longitude: 32.58, address: 'Sign-in' };
  const captured = loginLocationSnapshot(gps);
  gps.latitude = 1.2;
  assert.equal(captured.latitude, 0.31);
});
it('sign-in times use Uganda time regardless of the viewer timezone', () => {
  assert.equal(kampalaLoginTime('2026-12-04T07:00:00Z'), '10:00:00');
});