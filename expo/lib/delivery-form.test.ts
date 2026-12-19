import { expect, test } from "bun:test";

import { parseBags, parseKilograms, parseMoisture, ugandaDay } from "./delivery-form";

test("kilograms are read the way staff type them", () => {
  expect(parseKilograms("1240.5")).toBe(1240.5);
  expect(parseKilograms("1,240.5 kg")).toBe(1240.5);
  expect(parseKilograms(" 600 ")).toBe(600);
});

test("kilograms must be a figure above zero", () => {
  expect(parseKilograms("0")).toBeNull();
  expect(parseKilograms("")).toBeNull();
  expect(parseKilograms("-5")).toBeNull();
  expect(parseKilograms("12,5")).toBeNull();
  expect(parseKilograms("abc")).toBeNull();
});

test("bags must be a whole number above zero", () => {
  expect(parseBags("21")).toBe(21);
  expect(parseBags("21 bags")).toBe(21);
  expect(parseBags("0")).toBeNull();
  expect(parseBags("2.5")).toBeNull();
  expect(parseBags("")).toBeNull();
});

test("the delivery day follows the Uganda calendar", () => {
  const lateEvening = new Date("2026-12-18T22:30:00Z");
  expect(ugandaDay(0, lateEvening)).toBe("2026-12-19");
  expect(ugandaDay(1, lateEvening)).toBe("2026-12-18");
});

test("moisture is a reading between 0 and 100", () => {
  expect(parseMoisture("13.5")).toBe(13.5);
  expect(parseMoisture("13.5 %")).toBe(13.5);
  expect(parseMoisture("0")).toBe(0);
  expect(parseMoisture("100.1")).toBeNull();
  expect(parseMoisture("wet")).toBeNull();
});
