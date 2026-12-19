import { describe, expect, it } from "vitest";

import { addCustomer, recordHulling, recordPayment } from "./milling-record.server";

const now = new Date("2026-12-19T08:00:00Z");
const staff = { name: "Practice Miller" };
const CUSTOMER = "22222222-2222-4222-8222-222222222222";

// A stand-in for the database: one customer whose balance really moves, with every save recorded.
function fake(options: { owed?: number; savedBefore?: boolean; changedMeanwhile?: number; existing?: { phone: string | null }[] }) {
  const state = { owed: options.owed ?? 0, meanwhile: options.changedMeanwhile ?? 0 };
  const inserts: { table: string; value: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let wrote: "insert" | "update" | null = null;
    let next = 0;
    let expected: number | null = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "gte", "limit", "ilike"]) chain[method] = () => chain;
    chain["eq"] = (column: string, value: number) => (column === "current_balance" && (expected = value), chain);
    chain["insert"] = (value: Record<string, unknown>) => ((wrote = "insert"), inserts.push({ table, value }), chain);
    chain["update"] = (value: { current_balance: number }) => ((wrote = "update"), (next = value.current_balance), chain);
    chain["maybeSingle"] = () => Promise.resolve({ data: { id: CUSTOMER, full_name: "Practice Farmer", current_balance: state.owed }, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) => {
      if (wrote === "update") {
        // Someone else changed the balance between the read and the write: the write must not land.
        if (state.meanwhile > 0) {
          state.meanwhile -= 1;
          state.owed += 1000;
          return Promise.resolve({ data: [], error: null }).then(resolve);
        }
        if (expected !== state.owed) return Promise.resolve({ data: [], error: null }).then(resolve);
        state.owed = next;
        return Promise.resolve({ data: [{ id: CUSTOMER }], error: null }).then(resolve);
      }
      if (wrote === "insert") return Promise.resolve({ data: null, error: null }).then(resolve);
      if (table === "milling_customers") return Promise.resolve({ data: options.existing ?? [], error: null }).then(resolve);
      return Promise.resolve({ data: options.savedBefore ? [{ id: "x" }] : [], error: null }).then(resolve);
    };
    return chain;
  };
  return { client: { from } as never, inserts, state };
}

describe("recording milling work from the phone", () => {
  it("saves the hulling record and adds what was not paid to the customer's balance", async () => {
    const { client, inserts, state } = fake({ owed: 20_000 });
    const answer = await recordHulling(client, staff, { customerId: CUSTOMER, kilograms: 500, ratePerKg: 150, amountPaid: 50_000, seenTotal: 75_000 }, now);
    expect(answer).toEqual({ ok: true, balance: 45_000, message: "Hulling saved for Practice Farmer: UGX 75,000 charged, UGX 50,000 paid. Practice Farmer now owes UGX 45,000." });
    expect(inserts).toEqual([{ table: "milling_transactions", value: { customer_id: CUSTOMER, customer_name: "Practice Farmer", date: "2026-12-19", kgs_hulled: 500, rate_per_kg: 150, total_amount: 75_000, amount_paid: 50_000, balance: 25_000, notes: null, transaction_type: "hulling", created_by: "Practice Miller" } }]);
    expect(state.owed).toBe(45_000);
  });

  it("answers a save sent twice as already saved, without a second record", async () => {
    const { client, inserts, state } = fake({ owed: 20_000, savedBefore: true });
    const answer = await recordHulling(client, staff, { customerId: CUSTOMER, kilograms: 500, ratePerKg: 150, amountPaid: 50_000, seenTotal: 75_000 }, now);
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("already saved");
    expect(inserts).toHaveLength(0);
    expect(state.owed).toBe(20_000);
  });

  it("keeps another person's change to the balance when both record at once", async () => {
    const { client, state } = fake({ owed: 20_000, changedMeanwhile: 1 });
    const answer = await recordHulling(client, staff, { customerId: CUSTOMER, kilograms: 500, ratePerKg: 150, amountPaid: 50_000, seenTotal: 75_000 }, now);
    // The other change (+1,000) and this record's unpaid 25,000 are both in the balance.
    expect(state.owed).toBe(46_000);
    expect(answer.balance).toBe(46_000);
  });

  it("saves nothing when the charge shown on the phone is not the charge worked out here", async () => {
    const { client, inserts } = fake({ owed: 0 });
    const answer = await recordHulling(client, staff, { customerId: CUSTOMER, kilograms: 10, ratePerKg: 150, amountPaid: 0, seenTotal: 1_500 }, now);
    expect(answer).toEqual({ ok: false, balance: null, message: "The charge for this hulling is UGX 3,000, not UGX 1,500. Check the figures and save again." });
    expect(inserts).toHaveLength(0);
  });

  it("takes a payment only up to what the customer owes", async () => {
    const over = fake({ owed: 40_000 });
    expect(await recordPayment(over.client, staff, { customerId: CUSTOMER, amount: 40_001, method: "Cash" }, now)).toEqual({ ok: false, balance: null, message: "The customer owes UGX 40,000. Enter that or less." });
    expect(over.inserts).toHaveLength(0);
    const paid = fake({ owed: 40_000 });
    expect(await recordPayment(paid.client, staff, { customerId: CUSTOMER, amount: 15_000, method: "Mobile Money" }, now)).toEqual({ ok: true, balance: 25_000, message: "Payment of UGX 15,000 saved. Practice Farmer now owes UGX 25,000." });
    expect(paid.inserts[0]).toMatchObject({ table: "milling_cash_transactions", value: { amount_paid: 15_000, previous_balance: 40_000, new_balance: 25_000, payment_method: "Mobile Money", created_by: "Practice Miller" } });
    expect(paid.state.owed).toBe(25_000);
  });

  it("adds a customer with a local phone number, and refuses the same person twice", async () => {
    const fresh = fake({});
    expect((await addCustomer(fresh.client, { name: "  New   Farmer ", phone: "+256 772 000 333", openingBalance: 5_000 })).ok).toBe(true);
    expect(fresh.inserts).toEqual([{ table: "milling_customers", value: { full_name: "New Farmer", phone: "0772000333", address: null, opening_balance: 5_000, current_balance: 5_000, status: "Active" } }]);
    const again = fake({ existing: [{ phone: "0772000333" }] });
    expect((await addCustomer(again.client, { name: "New Farmer", phone: "0772000333" })).ok).toBe(false);
    expect(again.inserts).toHaveLength(0);
  });
});
