import { z } from "zod/v4";

const Vendor = z.object({
  id: z.string(),
  number: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  category: z.string(),
  notes: z.string().nullable(),
});

export const VendorListOutput = z.object({ vendors: z.array(Vendor) });
export const VendorAccountInput = z.object({ vendor: z.uuid() });
export const VendorAccountOutput = z.object({
  vendor: Vendor,
  // Whole-account totals in UGX; approved, paid and outstanding include recorded charges.
  requested: z.number(),
  approved: z.number(),
  paid: z.number(),
  outstanding: z.number(),
  records: z.array(
    z.object({
      id: z.string(),
      // Whether this is a request made for the vendor, or a payment sent outside a request.
      request: z.boolean(),
      at: z.iso.datetime({ offset: true }).nullable(),
      reference: z.string(),
      kind: z.string(),
      description: z.string(),
      state: z.string(),
      requested: z.number(),
      approved: z.number(),
      paid: z.number(),
      outstanding: z.number(),
      details: z.array(z.object({ label: z.string(), value: z.string() })),
    }),
  ),
});
