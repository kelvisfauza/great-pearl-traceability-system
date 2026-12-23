/** How long a saved push address is trusted before the phone says it again. */
export const RESAVE_AFTER_MS = 60_000;

/**
 * Whether this phone's push address has to be given to the server: always when it is new, and once more
 * (`again`, when the app comes back to the front) if the last save is older than a minute.
 */
export function saveDue(token: string, held: string | null, heldAt: number, now: number, again: boolean): boolean {
  if (!token) return false;
  if (token !== held) return true;
  return again && now - heldAt >= RESAVE_AFTER_MS;
}
