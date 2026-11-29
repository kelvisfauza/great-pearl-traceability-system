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
  entries: { amount: number; payment_reference: string }[], sources: CookingSalaryRequest[],
) {
  const normalise = (value: string) => value.trim().toLowerCase();
  const paidSources = [...new Map(sources.map(source => [source.id, source])).values()];
  const linkedRefs = new Set(paidSources.filter(source => source.paid_salary_amount > 0).flatMap(source => source.payment_references.map(normalise)));
  const manual = entries.filter(entry => !linkedRefs.has(normalise(entry.payment_reference)));
  const manualPaid = patriciaSalaryTotals(manual.map(entry => entry.amount)).paid;
  const vendorPaid = paidSources.reduce((sum, source) => sum + Number(source.paid_salary_amount), 0);
  const paid = manualPaid + vendorPaid;
  return { paid, vendorPaid, outstanding: Math.max(0, PATRICIA_MONTHLY_CAP - paid), excess: Math.max(0, paid - PATRICIA_MONTHLY_CAP), remainingInstalments: Math.max(0, Math.floor((PATRICIA_MONTHLY_CAP - paid) / PATRICIA_INSTALMENT)) };
}

export function patriciaSalaryTotals(amounts: number[]) {
  const paid = amounts.reduce((total, amount) => total + amount, 0);
  if (amounts.some(amount => amount !== PATRICIA_INSTALMENT) || paid > PATRICIA_MONTHLY_CAP) {
    throw new Error('Saved salary records do not match the agreed instalments.');
  }
  return { paid, outstanding: PATRICIA_MONTHLY_CAP - paid, remainingInstalments: 4 - amounts.length };
}

export function kampalaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}