import { describe, expect, it } from "bun:test";

import { hullingCharge, parseKilograms, parseShillings, parseShillingsOrZero } from "./money-form";

describe("typing money and kilograms", () => {
  it("reads whole shillings however they are typed", () => {
    expect(parseShillings("30,000")).toBe(30000);
    expect(parseShillings("UGX 30 000")).toBe(30000);
    expect(parseShillings("30000.5")).toBeNull();
    expect(parseShillings("0")).toBeNull();
    expect(parseShillings("")).toBeNull();
  });

  it("counts nothing typed as zero where zero is allowed", () => {
    expect(parseShillingsOrZero("")).toBe(0);
    expect(parseShillingsOrZero("0")).toBe(0);
    expect(parseShillingsOrZero("5,000")).toBe(5000);
    expect(parseShillingsOrZero("five")).toBeNull();
  });

  it("reads kilograms with a decimal", () => {
    expect(parseKilograms("1,240.5")).toBe(1240.5);
    expect(parseKilograms("62 kg")).toBe(62);
    expect(parseKilograms("0")).toBeNull();
    expect(parseKilograms("abc")).toBeNull();
  });

  it("charges as the website does", () => {
    expect(hullingCharge(500, 150)).toBe(75000);
    expect(hullingCharge(19.5, 150)).toBe(3000);
    expect(hullingCharge(20, 150)).toBe(3000);
  });
});
