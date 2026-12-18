// Uganda statutory payroll calculations (NSSF + URA PAYE).
// Pure functions — used by both UI preview and edge functions.

export const NSSF_EMPLOYEE_RATE = 0.05;
export const NSSF_EMPLOYER_RATE = 0.10;

export interface NSSFBreakdown {
  employee: number;
  employer: number;
  total: number;
}

export function calculateNSSF(gross: number, exempt = false): NSSFBreakdown {
  if (exempt || gross <= 0) return { employee: 0, employer: 0, total: 0 };
  const employee = Math.round(gross * NSSF_EMPLOYEE_RATE);
  const employer = Math.round(gross * NSSF_EMPLOYER_RATE);
  return { employee, employer, total: employee + employer };
}

/**
 * URA monthly PAYE (Income Tax (Amendment) Act 2026, effective 1 July 2026).
 * Bands are chosen by payroll month so earlier months keep the old schedule.
 */
export const PAYE_2026_EFFECTIVE = '2026-07-01';

export interface PayeOptions {
  exempt?: boolean;
  nonResident?: boolean;
  /** Payroll month, e.g. "December 2026", or an ISO date. Defaults to the new bands. */
  month?: string | Date;
}

function isBefore2026Change(month?: string | Date): boolean {
  if (!month) return false;
  const d = month instanceof Date ? month : new Date(/^\d{4}-\d{2}/.test(month) ? month : `${month} 1`);
  if (Number.isNaN(d.getTime())) return false;
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  return key < PAYE_2026_EFFECTIVE;
}

const surcharge = (x: number) => (x > 10_000_000 ? 0.10 * (x - 10_000_000) : 0);

function residentOld(x: number): number {
  if (x <= 235_000) return 0;
  if (x <= 335_000) return 0.10 * (x - 235_000);
  if (x <= 410_000) return 10_000 + 0.20 * (x - 335_000);
  return 25_000 + 0.30 * (x - 410_000) + surcharge(x);
}

function residentNew(x: number): number {
  if (x <= 335_000) return 0;
  if (x <= 410_000) return 0.20 * (x - 335_000);
  if (x <= 485_000) return 15_000 + 0.25 * (x - 410_000);
  return 33_750 + 0.30 * (x - 485_000) + surcharge(x);
}

/** Non-resident schedule (not amended in 2026; no tax-free threshold). */
function nonResident(x: number): number {
  if (x <= 335_000) return 0.10 * x;
  if (x <= 410_000) return 33_500 + 0.20 * (x - 335_000);
  return 48_500 + 0.30 * (x - 410_000) + surcharge(x);
}

export function calculatePAYE(taxable: number, opts: PayeOptions | boolean = {}): number {
  const o: PayeOptions = typeof opts === 'boolean' ? { exempt: opts } : opts;
  const x = Math.max(0, Number(taxable) || 0);
  if (o.exempt || x <= 0) return 0;
  const tax = o.nonResident ? nonResident(x) : isBefore2026Change(o.month) ? residentOld(x) : residentNew(x);
  return Math.round(tax);
}

export interface PayrollBreakdown {
  gross: number;
  nssfEmployee: number;
  nssfEmployer: number;
  nssfTotal: number;
  taxableIncome: number;
  paye: number;
  statutoryDeduction: number; // nssfEmployee + paye
  net: number;                // before non-statutory deductions (advance, time)
}

export interface PayrollOptions {
  nssfExempt?: boolean;
  payeExempt?: boolean;
  nonResident?: boolean;
  month?: string | Date;
}

export function calculatePayroll(gross: number, opts: PayrollOptions = {}): PayrollBreakdown {
  const g = Math.max(0, Number(gross) || 0);
  const nssf = calculateNSSF(g, opts.nssfExempt);
  const taxable = Math.max(0, g - nssf.employee);
  const paye = calculatePAYE(taxable, ({ exempt: opts.payeExempt, nonResident: opts.nonResident, month: opts.month } as any));
  const statutory = nssf.employee + paye;
  return {
    gross: g,
    nssfEmployee: nssf.employee,
    nssfEmployer: nssf.employer,
    nssfTotal: nssf.total,
    taxableIncome: taxable,
    paye,
    statutoryDeduction: statutory,
    net: Math.max(0, g - statutory),
  };
}

export function fmtUGX(n: number): string {
  return `UGX ${Math.round(Number(n) || 0).toLocaleString()}`;
}