/** Preview rules only: payment permission and replay protection must be enforced server-side. */
export const CHRISTMAS_GIFT_YEAR = 2026;
export const CHRISTMAS_GIFT_MAXIMUM = 200000;
export const CHRISTMAS_GIFT_START = '2026-12-18T00:00:00+03:00';

export function christmasGiftAmount(approvedScore: number | null): number | null {
  if (approvedScore === null) return null;
  if (!Number.isFinite(approvedScore) || approvedScore < 0 || approvedScore > 100) {
    throw new Error('Approved performance score must be between 0 and 100.');
  }
  // Whole shillings, rounded down so fractional scores never inflate the award.
  return Math.floor(CHRISTMAS_GIFT_MAXIMUM * approvedScore / 100);
}

export function christmasGiftDateReached(now: Date): boolean {
  return Number.isFinite(now.getTime()) && now.getTime() >= Date.parse(CHRISTMAS_GIFT_START);
}