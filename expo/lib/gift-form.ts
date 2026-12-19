// What the gift assessment form shows before sending. The server works the amount out again and refuses a save
// when the two differ, so this is only the preview.

/** The typed score as a number, or null while it is not a percentage from 0 to 100 with at most two decimals. */
export function scoreNumber(text: string): number | null {
  const value = text.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null;
  const score = Number(value);
  return score <= 100 ? score : null;
}

/** UGX 2,000 for each percentage point, up to UGX 200,000. */
export function giftAmount(score: number): number {
  return Math.round(score * 100) * 20;
}

/** Keeps the score field to digits and one decimal point. */
export function scoreText(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  return (dot < 0 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "")).slice(0, 6);
}

/** The words for what waits on the home screen. */
export function giftWorkText(work: { waiting: number; toAssess: number }): string {
  const parts = [work.waiting > 0 ? `${work.waiting} to approve` : null, work.toAssess > 0 ? `${work.toAssess} to assess` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Nothing waiting";
}
