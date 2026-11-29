export const PATRICIA_MONTHLY_CAP = 200000;
export const PATRICIA_INSTALMENT = 50000;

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