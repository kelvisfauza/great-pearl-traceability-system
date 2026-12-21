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
