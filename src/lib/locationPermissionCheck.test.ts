import { it } from 'node:test';
import assert from 'node:assert/strict';
import { checkLocationPermission } from './locationPermissionCheck';
it('an unanswered browser location request cannot block access indefinitely', async () => {
  const results: string[] = [];
  const stop = checkLocationPermission({ getCurrentPosition: () => {} }, s => results.push(s), 10);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(results, ['granted']); stop();
});
it('explicit permission denial still blocks access, including after fallback', async () => {
  const results: string[] = [];
  let deny: PositionErrorCallback | undefined;
  const stop = checkLocationPermission({ getCurrentPosition: (_, error) => { deny = error || undefined; } }, s => results.push(s), 10);
  await new Promise(resolve => setTimeout(resolve, 30));
  deny?.({ code: 1 } as GeolocationPositionError);
  assert.deepEqual(results, ['granted', 'denied']); stop();
});
it('unmounted location checks cannot update the page', async () => {
  const results: string[] = [];
  const stop = checkLocationPermission({ getCurrentPosition: () => {} }, s => results.push(s), 10);
  stop(); await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(results, []);
});