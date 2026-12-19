import { z } from "zod/v4";

export const DispatchDeskOutput = z.object({
  canConfirm: z.boolean(),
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
  contracts: z.array(z.object({ id: z.uuid(), reference: z.string(), buyer: z.string() })),
});

export const ConfirmClearanceInput = z.object({ id: z.uuid(), basis: z.enum(["contract", "spot"]), contractId: z.uuid().optional() });
export const ConfirmClearanceOutput = z.object({ ok: z.boolean(), message: z.string() });
