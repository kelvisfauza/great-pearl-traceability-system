export function kampalaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(now);
}

/** Reads the post_grn_cash_settlement response; throws the server's message when nothing was recorded. */
export function readGrnSettlementResult(data: any): { payment: any; lot: any; replayed: boolean } {
  if (!data || data.ok !== true) {
    throw new Error(data?.error || 'The payment could not be recorded. Nothing was saved.');
  }
  if (!data.payment?.id || !data.lot?.id) throw new Error('The saved payment could not be read back.');
  if (String(data.lot.payment_status).toUpperCase() !== 'FULLY_PAID' || Number(data.lot.balance_ugx) !== 0) {
    throw new Error('The GRN was not saved as fully paid. Ask Finance to check it before printing.');
  }
  return { payment: data.payment, lot: data.lot, replayed: !!data.replayed };
}
