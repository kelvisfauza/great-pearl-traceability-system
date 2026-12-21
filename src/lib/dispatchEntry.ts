// Rules for the phone's dispatch work: a new dispatch record, the store-and-buyer comparison report filed from
// it, and scanned documents. They mirror the website's Store Dispatch Monitoring form, EUDR dispatch comparison
// form and its upload checks, so a record saved from either place has the same shape.
const text = (value: string | null | undefined) => (value ?? "").trim();
const validDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) &&
  new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
const amount = (value: number | null | undefined) =>
  value === null ||
  value === undefined ||
  (Number.isFinite(value) && value >= 0);

export interface DispatchRecordEntry {
  date: string;
  vehicle: string;
  driver: string;
  driverPhone?: string | undefined;
  buyer?: string | undefined;
  coffeeType?: string | undefined;
  warehouse?: string | undefined;
  seals?: string | undefined;
  batches?: string | undefined;
  bags?: number | undefined;
  netKg?: number | undefined;
  remarks?: string | undefined;
  traceable: boolean;
}

/** Why a dispatch record cannot be saved, or null. The truck and the driver are required, as on the website. */
export function dispatchRecordProblem(
  entry: DispatchRecordEntry,
): string | null {
  if (!validDay(entry.date)) return "Enter the dispatch date as YYYY-MM-DD.";
  if (!text(entry.vehicle)) return "Enter the truck's number plate.";
  if (!text(entry.driver)) return "Enter the driver's name.";
  if (
    entry.bags !== undefined &&
    (!Number.isInteger(entry.bags) || entry.bags < 0)
  )
    return "Enter the bags loaded as a whole number.";
  if (!amount(entry.netKg)) return "Enter the weight in kilograms.";
  return null;
}

/** The row the website's dispatch record form saves. */
export function dispatchRecordRow(
  entry: DispatchRecordEntry,
  who: { name: string; email: string },
  formNumber: string,
) {
  const orNull = (value: string | undefined) => text(value) || null;
  return {
    form_number: formNumber,
    status: "dispatched",
    dispatch_date: entry.date,
    warehouse: orNull(entry.warehouse),
    coffee_type: orNull(entry.coffeeType),
    destination_buyer: orNull(entry.buyer),
    vehicle_registrations: text(entry.vehicle).toUpperCase(),
    seal_numbers: orNull(entry.seals),
    driver_name: text(entry.driver),
    driver_phone: orNull(entry.driverPhone),
    bags_loaded: entry.bags ?? null,
    net_weight: entry.netKg ?? null,
    total_weight_store: entry.netKg ?? null,
    batch_references: orNull(entry.batches),
    dispatched_by: who.name || who.email,
    remarks: orNull(entry.remarks),
    traceability_confirmed: entry.traceable,
    inputted_by: who.name || who.email,
    created_by: who.email,
    created_by_name: who.name || who.email,
  };
}

export const DEDUCTION_REASONS = [
  "Torn Bags",
  "Quality Issue",
  "Moisture",
  "Weight Discrepancy",
  "Other",
] as const;

export interface DispatchReportEntry {
  location: string;
  buyer: string;
  coffeeType: string;
  supervisor?: string | undefined;
  buyerBags: number;
  buyerKg: number;
  qualityChecked: boolean;
  qualityRemarks?: string | undefined;
  bagsDeducted: number;
  deductedKg: number;
  reasons: string[];
  remarks?: string | undefined;
}

export interface DispatchFormFacts {
  form_number: string;
  dispatch_date: string | null;
  vehicle_registrations: string | null;
  total_weight_store: number | null;
  bags_loaded: number | null;
  batch_references: string | null;
  traceability_confirmed: boolean | null;
  quality_analysis_attached: boolean | null;
  attachment_path: string | null;
  attachment_name: string | null;
  status: string | null;
}

/** Why a comparison report cannot be filed for this dispatch record, or null. */
export function dispatchReportProblem(
  form: DispatchFormFacts,
  entry: DispatchReportEntry,
): string | null {
  if (form.status === "filed")
    return `${form.form_number} already has its dispatch report.`;
  if (!form.dispatch_date)
    return "This dispatch record has no date. Correct it on the website first.";
  if (!text(entry.location))
    return "Enter where the coffee was dispatched from.";
  if (!text(entry.buyer)) return "Enter the buyer.";
  if (!text(entry.coffeeType)) return "Enter the coffee type.";
  if (!Number.isInteger(entry.buyerBags) || entry.buyerBags < 0)
    return "Enter the bags the buyer counted as a whole number.";
  if (!Number.isFinite(entry.buyerKg) || entry.buyerKg <= 0)
    return "Enter the weight the buyer measured.";
  if (!Number.isInteger(entry.bagsDeducted) || entry.bagsDeducted < 0)
    return "Enter the bags deducted as a whole number, or zero.";
  if (!Number.isFinite(entry.deductedKg) || entry.deductedKg < 0)
    return "Enter the kilograms deducted, or zero.";
  if (
    entry.reasons.some(
      (reason) => !(DEDUCTION_REASONS as readonly string[]).includes(reason),
    )
  )
    return "Choose the deduction reasons from the list.";
  if (
    (entry.bagsDeducted > 0 || entry.deductedKg > 0) &&
    entry.reasons.length === 0
  )
    return "Choose why the buyer deducted.";
  return null;
}

/** The store weight less the buyer's: positive when the buyer measured less. */
export const weightGap = (storeKg: number, buyerKg: number) =>
  Math.round((storeKg - buyerKg) * 100) / 100;

/** The row the website's comparison form saves for a one-truck dispatch read from its monitoring record. */
export function dispatchReportRow(
  form: DispatchFormFacts,
  entry: DispatchReportEntry,
  who: { name: string; email: string },
) {
  const storeKg = Number(form.total_weight_store) || 0;
  return {
    created_by: who.email,
    created_by_name: who.name || who.email,
    dispatch_date: form.dispatch_date ?? "",
    dispatch_location: text(entry.location),
    coffee_type: text(entry.coffeeType),
    destination_buyer: text(entry.buyer),
    dispatch_supervisor: text(entry.supervisor),
    vehicle_registrations: form.vehicle_registrations ?? "",
    trucks: [
      {
        truck_number: form.vehicle_registrations ?? "",
        total_bags_loaded: Number(form.bags_loaded) || 0,
        total_weight_store: storeKg,
        traceability_confirmed: form.traceability_confirmed === true,
        lot_batch_references: form.batch_references ?? "",
        quality_report_attached: form.quality_analysis_attached === true,
      },
    ],
    // The website stores the difference as the buyer's weight less the store's.
    buyer_verification: [
      {
        truck_number: 1,
        buyer_bags_count: entry.buyerBags,
        buyer_weight: entry.buyerKg,
        store_weight: storeKg,
        difference: Math.round((entry.buyerKg - storeKg) * 100) / 100,
      },
    ],
    quality_checked_by_buyer: entry.qualityChecked,
    buyer_quality_remarks: text(entry.qualityRemarks),
    bags_deducted: entry.bagsDeducted,
    deduction_reasons: entry.reasons,
    total_deducted_weight: entry.deductedKg,
    remarks: [`Dispatch record ${form.form_number}`, text(entry.remarks)]
      .filter(Boolean)
      .join("\n"),
    attachment_url: form.attachment_path,
    attachment_name: form.attachment_path
      ? form.attachment_name || `${form.form_number}.jpg`
      : null,
    weighbridge_tickets: [],
    status: "submitted",
  };
}

// ---- Scanned documents ----

export type ScanTarget = "clearance" | "monitoring" | "report" | "sale";
export const SCAN_MAX_BYTES = 10 * 1024 * 1024;
const SCAN_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Why this file cannot be attached, or null: a photo or a PDF of at most 10 MB. */
export function scanProblem(file: {
  mime: string;
  bytes: number;
}): string | null {
  if (!SCAN_TYPES[file.mime.toLowerCase()])
    return "Attach a photo (JPG, PNG or WebP) or a PDF.";
  if (!Number.isFinite(file.bytes) || file.bytes <= 0)
    return "This file is empty. Scan it again.";
  if (file.bytes > SCAN_MAX_BYTES)
    return "This file is larger than 10 MB. Take the photo again or choose a smaller file.";
  return null;
}

/** What the uploaded bytes really are, from their first bytes, whatever the phone said. */
export function scanKind(
  bytes: Uint8Array,
): "jpg" | "png" | "webp" | "pdf" | null {
  const starts = (...sig: number[]) =>
    sig.every((byte, i) => bytes[i] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "webp";
  return null;
}

export const scanBucket = (target: ScanTarget) =>
  target === "sale" ? "sales-documents" : "dispatch-attachments";
const safe = (name: string) =>
  name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "scan";

/** Where a record's scans live: the folders the website already uses. `key` is the record id, or the form number for a monitoring record. */
export function scanPrefix(target: ScanTarget, key: string): string {
  if (target === "clearance") return `clearance-forms/${key}/`;
  if (target === "monitoring") return `dispatch-forms/${safe(key)}_`;
  if (target === "report") return `dispatch-reports/${key}_`;
  return `grn/${key}-grn`;
}

export function scanPath(
  target: ScanTarget,
  key: string,
  file: { name: string; mime: string },
  now: number,
): string {
  const ext = SCAN_TYPES[file.mime.toLowerCase()] ?? "jpg";
  if (target === "clearance")
    return `${scanPrefix(target, key)}${now}-${safe(file.name)}`;
  if (target === "sale") return `${scanPrefix(target, key)}.${ext}`;
  return `${scanPrefix(target, key)}${now}.${ext}`;
}

/** Whether a path is one this record's scan may have been uploaded to. */
export const scanPathBelongs = (
  target: ScanTarget,
  key: string,
  path: string,
) => !path.includes("..") && path.startsWith(scanPrefix(target, key));
export const scanName = (name: string) =>
  name.replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 120) || "Scanned document";
