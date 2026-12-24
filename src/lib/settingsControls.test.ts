import { describe, expect, it } from "vitest";

import { SETTINGS_LIST } from "./settingsList";
import { SETTINGS_CONTROLS, changedValues, readValues, setPath, settingsControl, valuesProblem, writeValues, type Stored } from "./settingsControls";

const who = { email: "admin@example.test", now: "2026-12-24T09:00:00.000Z" };
const def = (id: string) => settingsControl(id)!;
const save = (id: string, stored: Stored, edit: Record<string, boolean | number | string | string[]>) => {
  const before = readValues(def(id), stored);
  const changed = changedValues(before, { ...before, ...edit });
  return { changed, problem: valuesProblem(def(id), stored, changed, { ...before, ...changed }), next: writeValues(def(id), stored, changed, who) };
};

describe("System Settings controls on the phone", () => {
  it("only describes controls the website lists, each once", () => {
    const ids = SETTINGS_CONTROLS.map((control) => control.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(SETTINGS_LIST.some((entry) => entry.id === id && !entry.advanced)).toBe(true);
  });

  it("shows the website's defaults where nothing is saved", () => {
    expect(readValues(def("automation"), {})).toMatchObject({ withdrawal_auto: true, withdrawal_limit: 30000, work_days: 3, meal_limit: 50000, meal_usual_multiplier: 1.5 });
    expect(readValues(def("overdraft"), {})).toMatchObject({ allow_wallet_transfer: false, allow_withdrawal: true });
    expect(readValues(def("sunday"), {})).toEqual({ enabled: true });
    expect(readValues(def("loyalty-awards"), {})).toEqual({ on: false });
    expect(readValues(def("loyalty-awards"), { suspended: true, mode: "off" })).toEqual({ on: false });
    expect(readValues(def("loyalty-awards"), { suspended: false, mode: "daily" })).toEqual({ on: true });
  });

  it("writes only what changed and keeps everything else in the saved record", () => {
    const stored = { withdrawal_auto: true, withdrawal_limit: 30000, work_days: 30, something_else: "kept" };
    const { changed, problem, next } = save("automation", stored, { withdrawal_limit: 20000 });
    expect(changed).toEqual({ withdrawal_limit: 20000 });
    expect(problem).toBeNull();
    expect(next).toEqual({ ...stored, withdrawal_limit: 20000, changed_by: who.email, changed_at: who.now });
  });

  it("refuses automatic limits outside the bounds the payout service enforces", () => {
    expect(save("automation", {}, { withdrawal_limit: 500001 }).problem).toBe("Automatic limit: enter 1,000 to 500,000.");
    expect(save("automation", {}, { max_per_day: 1.5 }).problem).toBe("Automatic withdrawals per person per day: whole numbers only.");
    expect(save("automation", {}, { meal_usual_multiplier: 2.5 }).problem).toBeNull();
  });

  it("keeps the loan floor and threshold under the maximum", () => {
    expect(save("loans", {}, { business_floor: 20_000_000 }).problem).toBe("The base entitlement floor cannot be above the maximum business loan.");
    expect(save("loans", {}, { business_max: 10_000_000 }).problem).toBeNull();
  });

  it("saves payment provider answers in their own place, fee by fee", () => {
    const stored = { gosente: { enabled: true, fee_tiers: [{ up_to: 500, fee: 0 }, { up_to: 60000, fee: 1800 }] }, sms: { yoola_enabled: true } };
    const labels = def("providers").sections(stored)[1]!.fields.map((field) => field.label);
    expect(labels).toEqual(["Fee up to UGX 500", "Fee up to UGX 60,000"]);
    const { next, problem } = save("providers", stored, { "gosente.fee_tiers.1.fee": 1600, "yo.enabled": false });
    expect(problem).toBeNull();
    expect(next).toEqual({ gosente: { enabled: true, fee_tiers: [{ up_to: 500, fee: 0 }, { up_to: 60000, fee: 1600 }] }, sms: { yoola_enabled: true }, yo: { enabled: false } });
    expect(def("providers").warn!(readValues(def("providers"), stored), { ...readValues(def("providers"), stored), "yo.enabled": false })).toContain("Turning a payment service off");
  });

  it("saves the downtime window as hours and minutes and checks the time zone", () => {
    const stored = { enabled: false, start_hour: 23, start_minute: 0, end_hour: 6, end_minute: 0, timezone: "Africa/Kampala", reason: "Nightly system maintenance" };
    expect(readValues(def("downtime"), stored)).toMatchObject({ start: "23:00", end: "06:00" });
    expect(save("downtime", stored, { start: "22:30" }).next).toMatchObject({ start_hour: 22, start_minute: 30, end_hour: 6 });
    expect(save("downtime", stored, { start: "25:00" }).problem).toBe("Start time: enter a time like 23:00.");
    expect(save("downtime", stored, { timezone: "Kasese" }).problem).toContain("time zone is not known");
    expect(save("downtime", stored, { start: "06:00" }).problem).toBe("The start and end times cannot be the same.");
  });

  it("turns TV slide switches into the hidden list and slides into headings and messages", () => {
    const stored = { speed: 1.5, ticker_items: ["We buy coffee"], custom_slides: [{ title: "Closed", body: "On 24th" }], hidden_slides: ["staff"] };
    expect(readValues(def("display-tv"), stored)).toMatchObject({ "show.staff": false, "show.brand": true, custom_slides: ["Closed\nOn 24th"] });
    const { next, problem } = save("display-tv", stored, { "show.staff": true, "show.suppliers": false, custom_slides: ["Closed\nOn 24th", "Merry Christmas\nFrom all of us"] });
    expect(problem).toBeNull();
    expect(next).toMatchObject({ hidden_slides: ["suppliers"], ticker_items: ["We buy coffee"], custom_slides: [{ title: "Closed", body: "On 24th" }, { title: "Merry Christmas", body: "From all of us" }] });
    expect(save("display-tv", stored, { custom_slides: ["\nNo heading"] }).problem).toBe("Announcement slides: every slide needs a heading.");
    expect(save("display-tv", stored, { speed: 5 }).problem).toBe("Slide speed: enter 0.5 to 4.");
  });

  it("replaces one answer deep in a record without touching its neighbours", () => {
    expect(setPath({ a: { b: [{ c: 1, d: 2 }, { c: 3 }] }, e: 5 }, "a.b.0.c", 9)).toEqual({ a: { b: [{ c: 9, d: 2 }, { c: 3 }] }, e: 5 });
  });
});
