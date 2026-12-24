import { describe, expect, it } from "bun:test";

import { answerProblem, draftFrom, formChanges, slideItem, slideParts, type FormField } from "./settings-form";

const field = (over: Partial<FormField> & Pick<FormField, "key" | "kind" | "label">): FormField => ({ unit: null, min: null, max: null, whole: true, maxLength: null, maxItems: null, ...over });
const limit = field({ key: "limit", kind: "number", label: "Automatic limit", unit: "UGX", min: 1000, max: 500000 });
const auto = field({ key: "auto", kind: "switch", label: "Pay automatically" });
const slides = field({ key: "slides", kind: "notes", label: "Announcement slides", maxItems: 2 });
const saved = draftFrom([
  { key: "limit", on: null, number: 30000, text: null, items: null },
  { key: "auto", on: true, number: null, text: null, items: null },
  { key: "slides", on: null, number: null, text: null, items: ["Closed\nOn 24th"] },
]);

describe("settings form", () => {
  it("sends nothing when nothing was changed", () => {
    expect(formChanges([limit, auto, slides], saved, draftFrom([]))).toEqual({ send: [], changes: [], problem: null });
    expect(formChanges([limit, auto, slides], saved, { ...saved, limit: { text: "30,000" } }).send).toEqual([]);
  });
  it("sends only the changed answers and says what changes", () => {
    const out = formChanges([limit, auto, slides], saved, { ...saved, limit: { text: "20000" }, auto: { on: false } });
    expect(out.send).toEqual([{ key: "limit", number: 20000 }, { key: "auto", on: false }]);
    expect(out.changes).toEqual([
      { label: "Automatic limit", from: "30,000 UGX", to: "20,000 UGX" },
      { label: "Pay automatically", from: "On", to: "Off" },
    ]);
    expect(out.problem).toBeNull();
  });
  it("stops an amount outside its limits before it is sent", () => {
    const out = formChanges([limit], saved, { ...saved, limit: { text: "600000" } });
    expect(out.problem).toBe("Automatic limit: Enter 1,000 to 500,000.");
    expect(out.send).toEqual([]);
    expect(answerProblem(limit, { text: "12.5" })).toBe("Whole numbers only.");
    expect(answerProblem(field({ key: "t", kind: "time", label: "Start" }), { text: "7:00" })).toBe("Enter a time like 23:00.");
  });
  it("keeps a slide's heading and message together", () => {
    expect(slideParts(slideItem("Merry Christmas", "From all of us\nat YEDA"))).toEqual({ title: "Merry Christmas", body: "From all of us\nat YEDA" });
    expect(formChanges([slides], saved, { ...saved, slides: { items: ["Closed\nOn 24th", "\nNo heading"] } }).problem).toBe("Announcement slides: Every slide needs a heading.");
    expect(formChanges([slides], saved, { ...saved, slides: { items: ["a\n", "b\n", "c\n"] } }).problem).toBe("Announcement slides: Keep it to 2.");
  });
  it("leaves alone a kind of question this app version does not know", () => {
    const odd = field({ key: "limit", kind: "__unknown__", label: "New thing" });
    expect(formChanges([odd], saved, { ...saved, limit: { text: "1" } }).send).toEqual([]);
  });
});
