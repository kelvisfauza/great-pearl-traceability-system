/**
 * Decides when the phone should sound an alert about requests waiting for this person's approval.
 * It rings when the app first sees something waiting and whenever the number goes up, never when it falls or stays.
 */
export function approvalAlert(previous: number | null, waiting: number): string | null {
  if (waiting <= 0) return null;
  if (previous !== null && waiting <= previous) return null;
  return waiting === 1 ? "1 request is waiting for your approval" : `${waiting} requests are waiting for your approval`;
}

export function waitingTotal(queues: { count: number }[]): number {
  return queues.reduce((sum, queue) => sum + Math.max(0, queue.count), 0);
}
