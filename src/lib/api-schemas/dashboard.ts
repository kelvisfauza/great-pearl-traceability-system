import { z } from "zod/v4";

import { BuyingPricesOutput } from "./trade";

const Total = z.object({ kg: z.number(), bags: z.number(), deliveries: z.number() });
const Month = Total.extend({ batches: z.number() });

export const DashboardOutput = z.object({
  // Today in Uganda, YYYY-MM-DD.
  day: z.string(),
  // Null for staff the delivery records are not open to: never zeros standing in for figures they may not see.
  purchases: z
    .object({
      today: Total,
      yesterday: Total,
      // Whole-number percentages; null when there is nothing to compare against.
      changeOnYesterday: z.number().nullable(),
      days: z.array(Total.extend({ day: z.string() })),
      thisMonth: Month,
      lastMonth: Month,
      changeOnLastMonth: z.number().nullable(),
    })
    .nullable(),
  // The saved buying prices; left out by older servers and when they could not be read.
  buyingPrices: BuyingPricesOutput.nullable().optional(),
});
