// Pure rules for Store-to-Sales contract allocation and Trade contract tracking.
// No database access; the future allocation routine must enforce the same rules.

export type WeightBasis = 'store' | 'dispatch' | 'accepted';

export interface ContractTerms {
  id: string;
  contractedKg: number;          // signed quantity plus signed extensions
  quality: string;
  periodStart: string;           // YYYY-MM-DD, Kampala
  periodEnd: string;             // latest signed end date (extensions included)
  signed: boolean;
  weightBasis?: WeightBasis | null;
}

export interface Allocation { contractId: string | null; kg: number; active: boolean; itemId: string; }

export interface AllocationRequest {
  itemId: string;
  itemKg: number;
  itemQuality: string;
  businessDate: string;          // actual release/sale date
  contractId: string | null;     // null = spot sale
  kg: number;
  spotReason?: string;
}

export type AllocationRefusal =
  | 'invalid_kg' | 'over_item' | 'over_contract' | 'spot_reason_required'
  | 'contract_unsigned' | 'quality_mismatch' | 'outside_period' | 'unknown_contract';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const norm = (s: string) => s.trim().toLowerCase();

export function itemRemainingKg(itemKg: number, itemId: string, allocations: Allocation[]): number {
  return itemKg - sum(allocations.filter(a => a.active && a.itemId === itemId).map(a => a.kg));
}

export function contractReservedKg(contractId: string, allocations: Allocation[]): number {
  return sum(allocations.filter(a => a.active && a.contractId === contractId).map(a => a.kg));
}

export function checkAllocation(
  req: AllocationRequest,
  contracts: ContractTerms[],
  allocations: Allocation[],
): { ok: true } | { ok: false; reason: AllocationRefusal } {
  if (!(req.kg > 0)) return { ok: false, reason: 'invalid_kg' };
  if (req.kg > itemRemainingKg(req.itemKg, req.itemId, allocations)) return { ok: false, reason: 'over_item' };
  if (req.contractId === null) {
    return req.spotReason?.trim() ? { ok: true } : { ok: false, reason: 'spot_reason_required' };
  }
  const c = contracts.find(x => x.id === req.contractId);
  if (!c) return { ok: false, reason: 'unknown_contract' };
  if (!c.signed) return { ok: false, reason: 'contract_unsigned' };
  if (norm(c.quality) !== norm(req.itemQuality)) return { ok: false, reason: 'quality_mismatch' };
  if (req.businessDate < c.periodStart || req.businessDate > c.periodEnd) return { ok: false, reason: 'outside_period' };
  if (req.kg > c.contractedKg - contractReservedKg(c.id, allocations)) return { ok: false, reason: 'over_contract' };
  return { ok: true };
}

export interface ContractEvidence { dispatchedKg: number; acceptedKg: number | null; storeKg: number; }

export type ContractStatus = 'running' | 'expiring_soon' | 'fulfilled' | 'expired_with_balance';

export interface ContractPosition {
  contractedKg: number; reservedKg: number; dispatchedKg: number;
  acceptedKg: number | null; creditedKg: number | null; outstandingKg: number | null;
  acceptanceDifferenceKg: number | null; status: ContractStatus; flags: string[];
}

/** Days between two YYYY-MM-DD dates. */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export function contractPosition(
  c: ContractTerms, allocations: Allocation[], ev: ContractEvidence, today: string, expiringDays = 14,
): ContractPosition {
  const flags: string[] = [];
  const reservedKg = contractReservedKg(c.id, allocations);
  let creditedKg: number | null = null;
  if (!c.weightBasis) flags.push('weight_basis_missing');
  else if (c.weightBasis === 'accepted') {
    if (ev.acceptedKg === null) flags.push('buyer_receipt_missing'); else creditedKg = ev.acceptedKg;
  } else creditedKg = c.weightBasis === 'dispatch' ? ev.dispatchedKg : ev.storeKg;
  if (ev.dispatchedKg > 0 && ev.acceptedKg === null && c.weightBasis !== 'accepted') flags.push('buyer_receipt_missing');
  const acceptanceDifferenceKg = ev.acceptedKg === null ? null : ev.dispatchedKg - ev.acceptedKg;
  if (acceptanceDifferenceKg) flags.push('quantity_difference');
  const outstandingKg = creditedKg === null ? null : c.contractedKg - creditedKg;

  let status: ContractStatus;
  if (outstandingKg !== null && outstandingKg <= 0 && flags.length === 0) status = 'fulfilled';
  else if (today > c.periodEnd) status = 'expired_with_balance';
  else if (daysBetween(today, c.periodEnd) <= expiringDays) status = 'expiring_soon';
  else status = 'running';

  return { contractedKg: c.contractedKg, reservedKg, dispatchedKg: ev.dispatchedKg, acceptedKg: ev.acceptedKg,
    creditedKg, outstandingKg, acceptanceDifferenceKg, status, flags };
}

export interface PriceComparison { status: 'compared' | 'no_reference' | 'not_comparable'; variancePerKg?: number; varianceTotal?: number; }

/** Signed variance (actual - reference) only when grade, station and specification match. */
export function comparePrice(
  actual: { pricePerKg: number; kg: number; grade: string; station: string; spec: string },
  reference: { pricePerKg: number; grade: string; station: string; spec: string } | null,
): PriceComparison {
  if (!reference || !(reference.pricePerKg > 0)) return { status: 'no_reference' };
  if (norm(actual.grade) !== norm(reference.grade) || norm(actual.station) !== norm(reference.station)
      || norm(actual.spec) !== norm(reference.spec)) return { status: 'not_comparable' };
  const variancePerKg = actual.pricePerKg - reference.pricePerKg;
  return { status: 'compared', variancePerKg, varianceTotal: Math.round(variancePerKg * actual.kg) };
}
