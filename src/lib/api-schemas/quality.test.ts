import { describe, expect, it } from "vitest";

import { AssessmentStartInput, DeliveryId } from "./quality";

describe("delivery numbers the phone may open for assessment", () => {
  it("accepts both styles of saved delivery number", () => {
    expect(DeliveryId.parse("20261214009")).toBe("20261214009");
    expect(DeliveryId.parse("ee41c6f0-5769-478f-82b7-0d049a3005c2")).toBe("ee41c6f0-5769-478f-82b7-0d049a3005c2");
    expect(AssessmentStartInput.safeParse({ deliveryId: "20261211004" }).success).toBe(true);
  });

  it("refuses an empty value or one with filter characters", () => {
    expect(DeliveryId.safeParse("").success).toBe(false);
    expect(DeliveryId.safeParse("1,or(id.neq.1)").success).toBe(false);
  });
});
