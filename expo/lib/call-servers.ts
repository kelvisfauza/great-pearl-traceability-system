import { getCallServers } from "./api.gen";
import { serversDue, serversUsable } from "./call-signal";
import type { IceServer } from "./call-types";

// Kept in memory only: they are fetched again whenever the app starts.
let kept: { servers: IceServer[]; at: number } | null = null;
let fetching: Promise<void> | null = null;

/** Fetches the connection details ahead of a call, when the ones held are missing or due for renewal. */
export function warmCallServers(): void {
  if (fetching || !serversDue(kept?.at ?? null, Date.now())) return;
  fetching = getCallServers()
    .then((found) => {
      if (found.iceServers.length > 0) kept = { servers: found.iceServers, at: Date.now() };
    })
    .catch(() => undefined)
    .finally(() => {
      fetching = null;
    });
}

/** The details held, if they can still be used; null means the call asks the server for them as before. */
export function heldCallServers(): IceServer[] | null {
  return kept && serversUsable(kept.at, Date.now()) ? kept.servers : null;
}

/** Signing out lets go of them. */
export function dropCallServers(): void {
  kept = null;
}
