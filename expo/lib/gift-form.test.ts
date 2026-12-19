import { describe, expect, test } from "bun:test";

import { giftAmount, giftWorkText, scoreNumber, scoreText } from "./gift-form";

describe("gift assessment form", () => {
  test("reads a score only from 0 to 100 with at most two decimals", () => {
    expect(scoreNumber("75")).toBe(75);
    expect(scoreNumber(" 33.33 ")).toBe(33.33);
    expect(scoreNumber("100")).toBe(100);
    for (const text of ["", "100.01", "101", "33.333", "-5", "abc", "7."]) expect(scoreNumber(text)).toBeNull();
  });
  test("previews UGX 2,000 for each percentage point", () => {
    expect(giftAmount(100)).toBe(200000);
    expect(giftAmount(75)).toBe(150000);
    expect(giftAmount(33.33)).toBe(66660);
    expect(giftAmount(0)).toBe(0);
  });
  test("keeps the score field to digits and one point", () => {
    expect(scoreText("7a5..5%")).toBe("75.5");
  });
  test("says what waits", () => {
    expect(giftWorkText({ waiting: 2, toAssess: 12 })).toBe("2 to approve · 12 to assess");
    expect(giftWorkText({ waiting: 0, toAssess: 3 })).toBe("3 to assess");
    expect(giftWorkText({ waiting: 0, toAssess: 0 })).toBe("Nothing waiting");
  });
});
