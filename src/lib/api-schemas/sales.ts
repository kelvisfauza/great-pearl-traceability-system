import { z } from "zod/v4";

const Month = z.object({ kg: z.number(), value: z.number(), sales: z.number() });

export const SalesDeskInput = z.object({
  // Matches the customer, the coffee type or the truck.
  search: z.string().max(100).optional(),
});

export const SalesDeskOutput = z.object({
  // Today in Uganda, YYYY-MM-DD.
  day: z.string(),
  thisMonth: Month,
  lastMonth: Month,
  // How many saved sales match, and the newest of them.
  matching: z.number(),
  sales: z.array(
    z.object({
      id: z.uuid(),
      date: z.string(),
      customer: z.string(),
      coffeeType: z.string(),
      kg: z.number(),
      unitPrice: z.number(),
      total: z.number(),
      moisture: z.string().nullable(),
      truck: z.string().nullable(),
      driver: z.string().nullable(),
      hasGrn: z.boolean(),
    }),
  ),
});

export const SalesCustomersOutput = z.object({
  customers: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      country: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
      active: z.boolean(),
      // From the saved sales under this customer's name.
      sales: z.number(),
      kg: z.number(),
      lastSale: z.string().nullable(),
    }),
  ),
});

export const AddSalesCustomerInput = z.object({
  name: z.string().trim().min(1).max(120),
  country: z.string().trim().min(1).max(80),
  email: z.string().trim().min(3).max(200),
  phone: z.string().trim().max(30).optional(),
});

export const AddSalesCustomerOutput = z.object({ ok: z.boolean(), message: z.string() });

export const SaleFormOutput = z.object({
  today: z.string(),
  yesterday: z.string(),
  customers: z.array(z.object({ id: z.uuid(), name: z.string() })),
  // Coffee types with stock to sell, and the kilograms in stock for each.
  coffee: z.array(z.object({ type: z.string(), availableKg: z.number() })),
});

export const RecordSaleInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  customerId: z.uuid(),
  coffeeType: z.string().trim().min(1).max(60),
  kg: z.number().positive().max(999_999.99),
  unitPrice: z.number().positive(),
  // The total the person saw; the save is refused when the server works out another figure.
  total: z.number(),
  moisture: z.number().optional(),
  truck: z.string().trim().max(120),
  driver: z.string().trim().max(120),
  // One id per filled form: a sale the phone kept offline and sends again is saved once.
  opId: z.uuid().optional(),
});

export const RecordSaleOutput = z.object({ ok: z.boolean(), message: z.string() });
