/**
 * Work that may finish after the caller has been answered, such as ringing a colleague's closed phone.
 * The hosting gives each request a way to keep such work alive; where it does not (the preview's own server),
 * this is undefined and the work is waited for as before, so nothing is ever dropped.
 */
export function afterAnswer(request: Request): ((work: Promise<unknown>) => void) | undefined {
  const keep = (request as Request & { waitUntil?: (work: Promise<unknown>) => void }).waitUntil;
  if (typeof keep !== "function") return undefined;
  return (work) => {
    try {
      keep.call(request, work);
    } catch {
      // The work has already started; it runs for as long as the request is alive.
    }
  };
}
