import { describe, expect, it } from "vitest";

import { approvedPrices, priceFacts, priceReview } from "./priceApproval";

const admin = { isAdmin: true, email: "admin@greatpearlcoffee.com" };

describe("price approval on the phone", () => {
  it("offers a waiting request to an administrator", () => {
    expect(priceReview({ status: "pending", submitted_by_email: "analyst@greatpearlcoffee.com" }, admin)).toEqual({ canApprove: true, note: null });
  });

  it("never lets the person who sent the prices approve them", () => {
    const review = priceReview({ status: "pending", submitted_by_email: " Admin@GreatPearlCoffee.com " }, admin);
    expect(review?.canApprove).toBe(false);
    expect(review?.note).toMatch(/your own/);
  });

  it("shows nothing to staff who are not administrators, or once it is decided", () => {
    expect(priceReview({ status: "pending", submitted_by_email: "a@b.c" }, { isAdmin: false, email: "x@y.z" })).toBeNull();
    expect(priceReview({ status: "approved", submitted_by_email: "a@b.c" }, admin)).toBeNull();
  });

  it("lists entered prices and leaves out the ones not entered", () => {
    const facts = priceFacts({ status: "pending", submitted_by_email: "a@b.c", target_date: "2026-12-23", drugar_local: 12500, kyarumba_sorted: 0, sorted_price: null });
    expect(facts).toContainEqual({ label: "Prices for", value: "23 Dec 2026" });
    expect(facts).toContainEqual({ label: "Head Office: Drugar", value: "UGX 12,500 per kg" });
    expect(facts.some((fact) => fact.label.startsWith("Kyarumba"))).toBe(false);
  });

  it("keeps a saved price when the request left it empty, and always takes the request's buying prices", () => {
    const saved = approvedPrices({ drugar_local: 12500, sorted_price: 0, arabica_buying_price: 11000, robusta_buying_price: 7000, station_params: {} }, { drugar_local: 12000, sorted_price: 9000, station_params: { drugar_local: { moisture: 14 } } }, "2026-12-22T19:00:00.000Z");
    expect(saved["drugar_local"]).toBe(12500);
    expect(saved["sorted_price"]).toBe(9000);
    expect(saved["arabica_buying_price"]).toBe(11000);
    expect(saved["robusta_buying_price"]).toBe(7000);
    expect(saved["station_params"]).toEqual({ drugar_local: { moisture: 14 } });
    expect(saved["last_updated"]).toBe("2026-12-22T19:00:00.000Z");
  });
});
