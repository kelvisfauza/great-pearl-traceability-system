import { describe, expect, it } from "bun:test";

import { parseGrams, parsePrice, parseReading } from "./assessment-form";

describe("assessment form", () => {
  it("reads a price per kilogram however it is typed", () => {
    expect(parsePrice("14,000")).toBe(14000);
    expect(parsePrice("UGX 11 400")).toBe(11400);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("14k")).toBeNull();
  });

  it("tells an empty reading from an impossible one", () => {
    expect(parseReading("")).toBeUndefined();
    expect(parseReading(" 7.6% ")).toBe(7.6);
    expect(parseReading("0")).toBe(0);
    expect(parseReading("101")).toBeNull();
    expect(parseReading("abc")).toBeNull();
  });
});

it("reads grams as typed", () => {
  expect(parseGrams("500")).toBe(500);
  expect(parseGrams("1,200 g")).toBe(1200);
  expect(parseGrams("0")).toBeNull();
  expect(parseGrams("half")).toBeNull();
});
