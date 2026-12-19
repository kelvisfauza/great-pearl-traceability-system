import { z } from "zod/v4";

export const SupplierListInput = z.object({ search: z.string().trim().max(80).optional() });
export const SupplierListOutput = z.object({
  total: z.number(),
  suppliers: z.array(z.object({ id: z.uuid(), name: z.string(), code: z.string(), phone: z.string().nullable(), origin: z.string().nullable() })),
});

export const SupplierInput = z.object({ id: z.uuid() });
export const SupplierOutput = z.object({
  id: z.uuid(),
  name: z.string(),
  code: z.string(),
  phone: z.string().nullable(),
  alternativePhone: z.string().nullable(),
  email: z.string().nullable(),
  origin: z.string().nullable(),
  registered: z.string().nullable(),
  canEdit: z.boolean(),
  // Bank details go only to staff who may edit the supplier.
  bank: z.object({ bankName: z.string().nullable(), accountName: z.string().nullable(), accountNumber: z.string().nullable() }).nullable(),
  deliveryCount: z.number(),
  totalKilograms: z.number(),
  lastDelivery: z.string().nullable(),
  deliveries: z.array(
    z.object({ id: z.string(), date: z.string(), kilograms: z.number(), bags: z.number(), coffeeType: z.string(), batch: z.string().nullable(), status: z.string() }),
  ),
});

export const SupplierUpdateInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(120),
  origin: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).optional(),
  alternativePhone: z.string().trim().max(30).optional(),
  email: z.union([z.email(), z.literal("")]).optional(),
  bankName: z.string().trim().max(120).optional(),
  accountName: z.string().trim().max(120).optional(),
  accountNumber: z.string().trim().max(60).optional(),
});
export const SupplierUpdateOutput = z.object({ ok: z.boolean(), message: z.string() });
