import { z } from "zod/v4";

export const DispatchDeskOutput = z.object({
  canConfirm: z.boolean(),
  canRecord: z.boolean(),
  waiting: z.number(),
  clearances: z.array(
    z.object({
      id: z.uuid(),
      formNumber: z.string(),
      deliveryNote: z.string().nullable(),
      date: z.string(),
      buyer: z.string(),
      vehicle: z.string().nullable(),
      driver: z.string().nullable(),
      coffeeType: z.string().nullable(),
      bags: z.number(),
      kilograms: z.number(),
      waiting: z.boolean(),
      state: z.string(),
      saleAttached: z.boolean(),
      scans: z.number(),
    }),
  ),
  monitoring: z.array(
    z.object({
      id: z.uuid(),
      formNumber: z.string(),
      date: z.string(),
      buyer: z.string().nullable(),
      vehicles: z.string().nullable(),
      coffeeType: z.string().nullable(),
      storeKilograms: z.number().nullable(),
      buyerKilograms: z.number().nullable(),
      difference: z.number().nullable(),
      scanAttached: z.boolean(),
      filed: z.boolean(),
      state: z.string(),
    }),
  ),
  reports: z.array(
    z.object({
      id: z.uuid(),
      date: z.string(),
      buyer: z.string(),
      coffeeType: z.string(),
      trucks: z.number(),
      storeKilograms: z.number(),
      buyerKilograms: z.number().nullable(),
      deductedKilograms: z.number(),
      preparedBy: z.string().nullable(),
      scanAttached: z.boolean(),
      state: z.string(),
    }),
  ),
});

export const ClearanceContractsInput = z.object({ id: z.uuid() });
export const ClearanceContractsOutput = z.object({
  formNumber: z.string(),
  buyer: z.string(),
  kilograms: z.number(),
  waiting: z.boolean(),
  matched: z.boolean(),
  contracts: z.array(
    z.object({ id: z.uuid(), reference: z.string(), buyer: z.string() }),
  ),
});

export const ConfirmClearanceInput = z.object({
  id: z.uuid(),
  basis: z.enum(["contract", "spot"]),
  contractId: z.uuid().optional(),
});
export const ConfirmClearanceOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
});

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Words = (max: number) => z.string().trim().max(max).optional();
export const DispatchAnswer = z.object({
  ok: z.boolean(),
  message: z.string(),
});

export const DispatchRecordInput = z.object({
  date: Day,
  vehicle: z.string().trim().min(1).max(60),
  driver: z.string().trim().min(1).max(120),
  driverPhone: Words(30),
  buyer: Words(160),
  coffeeType: Words(60),
  warehouse: Words(120),
  seals: Words(200),
  batches: Words(300),
  bags: z.number().int().min(0).max(100_000).optional(),
  netKg: z.number().min(0).max(1_000_000).optional(),
  remarks: Words(1000),
  traceable: z.boolean(),
  // One number per filled form: a dispatch sent twice with it is saved once.
  opId: z.uuid().optional(),
});

export const DispatchReportFormInput = z.object({ id: z.uuid() });
export const DispatchReportFormOutput = z.object({
  formNumber: z.string(),
  date: z.string(),
  vehicle: z.string().nullable(),
  location: z.string(),
  buyer: z.string(),
  coffeeType: z.string(),
  supervisor: z.string(),
  storeKilograms: z.number(),
  storeBags: z.number(),
  filed: z.boolean(),
  canFile: z.boolean(),
});

export const DispatchReportInput = z.object({
  id: z.uuid(),
  // The store weight the person saw when filling in the report.
  storeKilograms: z.number(),
  location: z.string().trim().min(1).max(120),
  buyer: z.string().trim().min(1).max(160),
  coffeeType: z.string().trim().min(1).max(60),
  supervisor: Words(120),
  buyerBags: z.number().int().min(0).max(100_000),
  buyerKg: z.number().min(0).max(1_000_000),
  qualityChecked: z.boolean(),
  qualityRemarks: Words(1000),
  bagsDeducted: z.number().int().min(0).max(100_000),
  deductedKg: z.number().min(0).max(1_000_000),
  reasons: z.array(z.string().max(40)).max(5),
  remarks: Words(1000),
});

// ---- Scanned documents on clearance forms, dispatch records, dispatch reports and sales ----
const Target = z.enum(["clearance", "monitoring", "report", "sale"]);
export const ScanDeskInput = z.object({ target: Target, id: z.uuid() });
export const ScanDeskOutput = z.object({
  title: z.string(),
  detail: z.string(),
  files: z.array(z.object({ name: z.string() })),
  // False when this record keeps one document and already has it.
  canAdd: z.boolean(),
  note: z.string().nullable(),
});
export const StartScanInput = z.object({
  target: Target,
  id: z.uuid(),
  name: z.string().min(1).max(200),
  mime: z.string().max(100),
  bytes: z.number(),
});
export const StartScanOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  uploadUrl: z.string().nullable(),
  path: z.string().nullable(),
});
export const FinishScanInput = z.object({
  target: Target,
  id: z.uuid(),
  path: z.string().min(1).max(400),
  name: z.string().min(1).max(200),
});
export const OpenScanInput = z.object({
  target: Target,
  id: z.uuid(),
  index: z.number().int().min(0).max(200),
});
export const OpenScanOutput = z.object({ url: z.string().nullable() });
