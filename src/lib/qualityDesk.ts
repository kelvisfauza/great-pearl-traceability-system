// Rules for the phone Quality screen, shared with its server operation. They follow the website's Quality
// Control page: what counts as waiting, when a delivery is overdue and which price an assessment shows.

/** A delivery is overdue once it has waited more than this many days; the website's Quality page uses the same number. */
export const QUALITY_OVERDUE_DAYS = 3;

const WAITING_STATUSES = new Set(["pending", "quality_review"]);

/** Whole days from the delivery day to today, both YYYY-MM-DD in Uganda time. Never negative. */
export function daysWaiting(day: string | null | undefined, today: string): number {
  const from = Date.parse(`${(day ?? "").slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

export const isOverdueWait = (days: number) => days > QUALITY_OVERDUE_DAYS;

export interface WaitingRecord {
  id: string;
  batch_number: string | null;
  status: string | null;
  created_at: string;
}

export interface AssessmentLink {
  store_record_id: string | null;
  batch_number: string | null;
}

/**
 * Deliveries still waiting for Quality, newest first: status pending or quality review, no saved assessment for
 * the delivery or its batch, and one row per batch number (the newest). A delivery without a batch number is
 * left out, as on the website.
 */
export function waitingForQuality<T extends WaitingRecord>(records: T[], assessments: AssessmentLink[]): T[] {
  const assessedIds = new Set<string>();
  const assessedBatches = new Set<string>();
  for (const assessment of assessments) {
    if (assessment.store_record_id) assessedIds.add(assessment.store_record_id);
    if (assessment.batch_number) assessedBatches.add(assessment.batch_number);
  }
  const byBatch = new Map<string, T>();
  for (const record of records) {
    if (!WAITING_STATUSES.has(record.status ?? "")) continue;
    if (!record.batch_number) continue;
    if (assessedIds.has(record.id) || assessedBatches.has(record.batch_number)) continue;
    const kept = byBatch.get(record.batch_number);
    if (!kept || Date.parse(record.created_at) > Date.parse(kept.created_at)) byBatch.set(record.batch_number, record);
  }
  return [...byBatch.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

const ASSESSMENT_STATUSES: Record<string, string> = {
  pending: "Pending",
  assessed: "Assessed",
  approved: "Approved",
  submitted_to_finance: "Sent to Finance",
  paid: "Paid",
  in_drying: "In drying",
  rejected: "Rejected",
  pending_admin_pricing: "Awaiting admin pricing",
};

/** Where a saved assessment stands, in plain words. An unknown status is shown as saved, never guessed. */
export function assessmentStatusLabel(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase();
  if (!key) return "Not set";
  return ASSESSMENT_STATUSES[key] ?? (status ?? "").trim();
}

export interface AssessmentPrices {
  final_price: number | string | null;
  suggested_price: number | string | null;
  admin_discretion_buy: boolean | null;
  admin_discretion_price: number | string | null;
}

/**
 * The price per kilogram an assessment shows: an administrator's discretion price when the coffee was bought
 * at discretion, otherwise the final price, otherwise the suggested price. Null when none is saved.
 */
export function assessmentPrice(row: AssessmentPrices): number | null {
  const positive = (value: number | string | null) => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  };
  if (row.admin_discretion_buy === true) {
    const discretion = positive(row.admin_discretion_price);
    if (discretion !== null) return discretion;
  }
  return positive(row.final_price) ?? positive(row.suggested_price);
}
