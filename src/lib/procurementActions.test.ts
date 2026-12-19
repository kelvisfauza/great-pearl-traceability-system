import { describe, expect, it } from "vitest";

import { actionCounts, groupActions, lastDeliveries, procurementActions, type ActionSources } from "./procurementActions";

const now = Date.parse("2026-12-19T09:00:00Z");
const options = { now, formatDay: (date: string) => date };
const full = { phone: "0772000111", origin: "Kasese", bank_name: "Bank", account_number: "1" };
const sources = (over: Partial<ActionSources>): ActionSources => ({
  suppliers: [], bookings: [], supContracts: [], buyContracts: [], advances: [], lastDelivery: new Map(), todayKg: 10, ...over,
});

describe("procurement follow-ups", () => {
  it("takes each supplier's latest delivery from every saved delivery, in any order", () => {
    const last = lastDeliveries([
      { supplier_id: "a", supplier_name: "A", date: "2026-03-01" },
      { supplier_id: "a", supplier_name: "A", date: "2026-12-10" },
      { supplier_id: null, supplier_name: "B", date: "2026-01-05" },
    ]);
    expect(last.get("a")).toBe("2026-12-10");
    expect(last.get("B")).toBe("2026-01-05");
  });

  it("calls a supplier never delivered only when no delivery exists and they registered over 14 days ago", () => {
    const items = procurementActions(
      sources({
        suppliers: [
          { id: "old", name: "Old Timer", date_registered: "2026-01-01", ...full },
          { id: "none", name: "No Coffee", date_registered: "2026-11-01", ...full },
          { id: "new", name: "Just Joined", date_registered: "2026-12-10", ...full },
        ],
        lastDelivery: new Map([["old", "2026-02-01"]]),
      }),
      options,
    );
    expect(items.map((i) => i.id)).toEqual(["inactive-old", "nodel-none"]);
    expect(items[0]?.group).toBe("Dormant suppliers");
  });

  it("marks a supplier dormant after 21 days and urgent after 45", () => {
    const items = procurementActions(
      sources({
        suppliers: [
          { id: "a", name: "A", ...full },
          { id: "b", name: "B", ...full },
          { id: "c", name: "C", ...full },
        ],
        lastDelivery: new Map([["a", "2026-12-01"], ["b", "2026-11-25"], ["c", "2026-11-01"]]),
      }),
      options,
    );
    expect(items.map((i) => [i.id, i.severity])).toEqual([["inactive-c", "critical"], ["inactive-b", "warning"]]);
  });

  it("lists what is missing from a supplier's profile", () => {
    const [item] = procurementActions(
      sources({ suppliers: [{ id: "a", name: "A", phone: "07", origin: "", bank_name: null, account_number: "1" }], lastDelivery: new Map([["a", "2026-12-18"]]) }),
      options,
    );
    expect(item?.detail).toBe("Missing origin, bank name — complete before the next payment run.");
  });

  it("flags overdue and expiring bookings with coffee still to deliver, and ignores cancelled or delivered ones", () => {
    const booking = { supplier_name: "A", coffee_type: "Arabica", booked_quantity_kg: 1000, delivered_quantity_kg: 400, remaining_quantity_kg: 600, status: "active" };
    const items = procurementActions(
      sources({
        bookings: [
          { id: "late", ...booking, expected_delivery_date: "2026-12-15", expiry_date: "2026-12-30" },
          { id: "soon", ...booking, expected_delivery_date: "2026-12-28", expiry_date: "2026-12-24" },
          { id: "done", ...booking, remaining_quantity_kg: 0, expected_delivery_date: "2026-12-01" },
          { id: "off", ...booking, status: "Cancelled", expected_delivery_date: "2026-12-01" },
        ],
      }),
      options,
    );
    expect(items.map((i) => [i.id, i.severity])).toEqual([["bk-late-late", "critical"], ["bk-exp-soon", "warning"]]);
  });

  it("flags advances outstanding for 30 days and a day with no purchases", () => {
    const items = procurementActions(
      sources({
        suppliers: [{ id: "a", name: "A", ...full }],
        lastDelivery: new Map([["a", "2026-12-18"]]),
        advances: [
          { id: "1", supplier_id: "a", outstanding_ugx: 50000, is_closed: false, issued_at: "2026-11-01T00:00:00Z" },
          { id: "2", supplier_id: "a", outstanding_ugx: 50000, is_closed: false, issued_at: "2026-12-10T00:00:00Z" },
          { id: "3", supplier_id: "a", outstanding_ugx: 0, is_closed: false, issued_at: "2026-06-01T00:00:00Z" },
        ],
        todayKg: 0,
      }),
      options,
    );
    expect(items.map((i) => i.id)).toEqual(["adv-1", "no-purchase-today"]);
    expect(actionCounts(items)).toEqual({ critical: 0, warning: 1, info: 1 });
    expect(groupActions(items).map(([group, list]) => [group, list.length])).toEqual([["Advances due for recovery", 1], ["Daily intake", 1]]);
  });
});
