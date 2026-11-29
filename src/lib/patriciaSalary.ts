export const PATRICIA_MONTHLY_CAP = 200000;
export const PATRICIA_INSTALMENT = 50000;

export type CookingSalaryRequest = {
  id: string; invoice_number: string | null; paper_document_number: string | null;
  request_type: string; description: string; status: string; requested_amount: number;
  recorded_paid_amount: number; salary_amount: number | null; charge_amount: number | null;
  paid_salary_amount: number; payment_references: string[]; last_paid_at: string | null;
  needs_review: boolean;
};

export function linkedPatriciaSalaryTotals(
  entries: { amount: number; payment_reference: string }[], sources: CookingSalaryRequest[], waived = 0,
) {
  if (!Number.isFinite(waived) || waived < 0 || waived > PATRICIA_MONTHLY_CAP) throw new Error('Invalid saved salary waiver.');
  const normalise = (value: string) => value.trim().toLowerCase();
  const paidSources = [...new Map(sources.map(source => [source.id, source])).values()];
  const linkedRefs = new Set(paidSources.filter(source => source.paid_salary_amount > 0).flatMap(source => source.payment_references.map(normalise)));
  const manual = entries.filter(entry => !linkedRefs.has(normalise(entry.payment_reference)));
  const manualPaid = patriciaSalaryTotals(manual.map(entry => entry.amount)).paid;
  const vendorPaid = paidSources.reduce((sum, source) => sum + Number(source.paid_salary_amount), 0);
  const paid = manualPaid + vendorPaid;
  return { paid, vendorPaid, waived, outstanding: Math.max(0, PATRICIA_MONTHLY_CAP - paid - waived), excess: Math.max(0, paid + waived - PATRICIA_MONTHLY_CAP), remainingInstalments: Math.max(0, Math.floor((PATRICIA_MONTHLY_CAP - paid - waived) / PATRICIA_INSTALMENT)) };
}

export function patriciaSalaryTotals(amounts: number[]) {
  const paid = amounts.reduce((total, amount) => total + amount, 0);
  if (amounts.some(amount => amount !== PATRICIA_INSTALMENT) || paid > PATRICIA_MONTHLY_CAP) {
    throw new Error('Saved salary records do not match the agreed instalments.');
  }
  return { paid, outstanding: PATRICIA_MONTHLY_CAP - paid, remainingInstalments: 4 - amounts.length };
}

export function patriciaHistoryMonths(today = kampalaDate()) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return date.toISOString().slice(0, 7);
  });
}

export function patriciaMonthSummary(entries: { amount: number; payment_reference: string }[], sources: CookingSalaryRequest[], waived = 0) {
  const uniqueSources = [...new Map(sources.map(source => [source.id, source])).values()];
  const totals = linkedPatriciaSalaryTotals(entries, uniqueSources, waived);
  const reviewCount = uniqueSources.filter(source => source.needs_review).length;
  const pendingSalary = uniqueSources.filter(source => !source.needs_review && source.paid_salary_amount === 0 && !['rejected', 'failed', 'reversed', 'cancelled'].includes(source.status))
    .reduce((sum, source) => sum + Number(source.salary_amount || 0), 0);
  const status = totals.excess > 0 ? 'over_cap' : reviewCount > 0 ? 'needs_review' : totals.outstanding === 0 ? 'closed' : 'outstanding';
  return { ...totals, reviewCount, pendingSalary, status };
}

export function kampalaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}