import { describe, expect, it } from "vitest";

import {
  sampleTypeLabel,
  samplingOrderProblem,
  samplingStatusLabel,
  samplingWaiting,
} from "./samplingOrders";

const order = {
  supplierName: "Bukonzo Growers",
  sampleType: "delivery",
  sampledBy: "Kamugisha Ben",
};

describe("samplingOrderProblem", () => {
  it("requires supplier, sample type and sampled by", () => {
    expect(samplingOrderProblem(order, true)).toBeNull();
    expect(samplingOrderProblem({ ...order, supplierName: "  " }, true)).toBe(
      "Supplier, sample type and sampled by are required.",
    );
    expect(samplingOrderProblem({ ...order, sampledBy: "" }, true)).toBe(
      "Supplier, sample type and sampled by are required.",
    );
    expect(samplingOrderProblem({ ...order, sampleType: "" }, true)).toBe(
      "Supplier, sample type and sampled by are required.",
    );
  });

  it("lets only an offer sample name someone outside the supplier list", () => {
    expect(samplingOrderProblem(order, false)).toBe(
      "Pick the supplier from the supplier list. Only offer samples can use a typed name.",
    );
    expect(
      samplingOrderProblem({ ...order, sampleType: "dispatch" }, false),
    ).not.toBeNull();
    expect(
      samplingOrderProblem({ ...order, sampleType: "offer_sample" }, false),
    ).toBeNull();
  });

  it("keeps moisture between 0 and 100%", () => {
    expect(samplingOrderProblem({ ...order, moisture: 13.5 }, true)).toBeNull();
    expect(samplingOrderProblem({ ...order, moisture: 0 }, true)).toBeNull();
    expect(samplingOrderProblem({ ...order, moisture: 100.1 }, true)).toBe(
      "Moisture must be between 0 and 100%.",
    );
    expect(samplingOrderProblem({ ...order, moisture: -1 }, true)).toBe(
      "Moisture must be between 0 and 100%.",
    );
  });

  it("refuses a sample type the website does not have", () => {
    expect(samplingOrderProblem({ ...order, sampleType: "other" }, true)).toBe(
      "Choose the sample type.",
    );
  });
});

describe("sampling order words", () => {
  it("names the status as the website does", () => {
    expect(samplingStatusLabel("assessed")).toBe("Assessed");
    expect(samplingStatusLabel("received")).toBe("Received in lab");
    expect(samplingStatusLabel("pending")).toBe("Pending");
    expect(samplingWaiting("pending")).toBe(true);
    expect(samplingWaiting("received")).toBe(true);
    expect(samplingWaiting("assessed")).toBe(false);
  });

  it("names each sample type and shows an unknown one as saved", () => {
    expect(sampleTypeLabel("offer_sample")).toBe("Offer sample");
    expect(sampleTypeLabel("lab_recheck")).toBe("lab recheck");
  });
});

describe("receiving a sample in the lab", () => {
  it("needs the grams received and a moisture reading", async () => {
    const { sampleReceiptProblem } = await import("./samplingOrders");
    expect(sampleReceiptProblem(500, 12.5)).toBeNull();
    expect(sampleReceiptProblem(500, 0)).toBeNull();
    expect(sampleReceiptProblem(undefined, 12.5)).toBe("Type the grams received to confirm the sample.");
    expect(sampleReceiptProblem(0, 12.5)).toBe("Type the grams received to confirm the sample.");
    expect(sampleReceiptProblem(500, undefined)).toBe("Type the moisture reading to confirm the sample.");
    expect(sampleReceiptProblem(500, 101)).toBe("Moisture must be between 0 and 100%.");
  });
});
