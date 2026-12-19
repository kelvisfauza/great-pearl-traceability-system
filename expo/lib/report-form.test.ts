import { describe, expect, it } from "bun:test";

import { parseAmount, parseCount } from "./report-form";

describe("daily report figures", () => {
  it("counts an empty figure as zero, as the website does", () => {
    expect(parseCount("")).toBe(0);
    expect(parseAmount("  ", 1_000_000)).toBe(0);
  });

  it("reads whole suppliers and refuses anything else", () => {
    expect(parseCount("12")).toBe(12);
    expect(parseCount("1,200")).toBe(1200);
    expect(parseCount("2.5")).toBeNull();
    expect(parseCount("three")).toBeNull();
  });

  it("reads kilograms and prices the way they are typed", () => {
    expect(parseAmount("1,240.5 kg", 10_000_000)).toBe(1240.5);
    expect(parseAmount("UGX 14 800", 1_000_000)).toBe(14800);
    expect(parseAmount("-5", 1_000_000)).toBeNull();
    expect(parseAmount("2000000", 1_000_000)).toBeNull();
  });
});
