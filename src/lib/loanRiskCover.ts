// Risk cover fee tiers (higher evaluation score = safer borrower).
export function riskCoverRate(score: number | null | undefined): number {
  const s = Number(score);
  if (!Number.isFinite(s)) return 0;
  if (s >= 70) return 0;
  if (s >= 40) return 0.05;
  return 0.10;
}
export function riskCoverFee(requested: number, score: number | null | undefined): number {
  return Math.ceil(Math.max(0, requested) * riskCoverRate(score));
}
