import { describe, expect, it } from "vitest";

import { decideProcurementReview } from "./procurement-review.server";

const ID = "99999999-9999-4999-8999-999999999991";
const APPROVAL = { id: ID, title: "Fuel for field visit", type: "Requisition", amount: 85000, requestedby: "driver@example.com", requestedby_name: "Practice Driver", status: "Pending Admin" };
const MEAL = { id: ID, request_type: "meal_plan", provider_name: "Mama Joy", phone: "0772000111", amount: 120000, status: "pending", meal_correction_pending: false, service_provider_id: null as string | null };

// A stand-in for the database, the review routine and the notice service: calls are recorded, nothing is saved or sent.
function fake(rows: { request: unknown; review?: { decision: string } | null }, saved: unknown = { ok: true }, notice: unknown = { ok: true }) {
  const calls: { rpc: unknown[]; notices: unknown[] } = { rpc: [], notices: [] };
  const table = (name: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq"]) chain[method] = () => chain;
    chain["maybeSingle"] = () => Promise.resolve({ data: name === "procurement_reviews" ? (rows.review ?? null) : rows.request, error: null });
    return chain;
  };
  const client = {
    from: table,
    rpc: (name: string, args: unknown) => (calls.rpc.push({ name, args }), Promise.resolve({ data: saved, error: null })),
    functions: { invoke: (name: string, request: unknown) => (calls.notices.push({ name, request }), Promise.resolve({ data: notice, error: null })) },
  };
  return { client: client as never, calls };
}

describe("deciding a Procurement Review request from the phone", () => {
  it("clears through the website's routine with the saved request's own details, then tells the administrators", async () => {
    const { client, calls } = fake({ request: APPROVAL });
    const answer = await decideProcurementReview(client, { key: `approval_requests:${ID}`, decision: "clear", notes: " Receipts checked ", seenAmount: 85000 });
    expect(answer).toEqual({ ok: true, message: "Cleared for admin approval. The administrators have been told by email and text." });
    expect(calls.rpc).toEqual([
      { name: "submit_procurement_review", args: { _source_table: "approval_requests", _record_id: ID, _decision: "approved", _notes: "Receipts checked", _request_title: "Fuel for field visit", _requested_by: "Practice Driver", _amount: 85000 } },
    ]);
    expect(calls.notices).toEqual([{ name: "procurement-review-notify", request: { body: { mode: "reviewed", source_table: "approval_requests", record_id: ID } } }]);
  });

  it("saves nothing for a rejection without a reason, a changed amount or an already decided request", async () => {
    const noReason = fake({ request: APPROVAL });
    expect((await decideProcurementReview(noReason.client, { key: `approval_requests:${ID}`, decision: "reject", seenAmount: 85000 })).ok).toBe(false);
    const changed = fake({ request: APPROVAL });
    expect((await decideProcurementReview(changed.client, { key: `approval_requests:${ID}`, decision: "clear", seenAmount: 80000 })).message).toContain("amount on this request has changed");
    const decided = fake({ request: APPROVAL, review: { decision: "approved" } });
    expect((await decideProcurementReview(decided.client, { key: `approval_requests:${ID}`, decision: "reject", notes: "No", seenAmount: 85000 })).message).toContain("already been reviewed");
    const gone = fake({ request: { ...APPROVAL, status: "Approved" } });
    expect((await decideProcurementReview(gone.client, { key: `approval_requests:${ID}`, decision: "clear", seenAmount: 85000 })).message).toContain("no longer waiting");
    for (const each of [noReason, changed, decided, gone]) expect([...each.calls.rpc, ...each.calls.notices]).toHaveLength(0);
  });

  it("leaves a meal plan without a vendor account, and a meal-plan correction, to the website, but may reject the first", async () => {
    const meal = fake({ request: MEAL });
    expect(await decideProcurementReview(meal.client, { key: `provider_submission_requests:${ID}`, decision: "clear", seenAmount: 120000 })).toMatchObject({ ok: false, message: expect.stringContaining("Choose a vendor account") });
    expect(meal.calls.rpc).toHaveLength(0);
    // With a vendor account chosen on the phone, it is attached first and then the request is cleared.
    const VENDOR = "b2000000-0000-4000-8000-000000000002";
    const withVendor = fake({ request: MEAL });
    expect((await decideProcurementReview(withVendor.client, { key: `provider_submission_requests:${ID}`, decision: "clear", seenAmount: 120000, vendorId: VENDOR })).ok).toBe(true);
    expect(withVendor.calls.rpc).toHaveLength(2);
    const reject = fake({ request: MEAL });
    expect((await decideProcurementReview(reject.client, { key: `provider_submission_requests:${ID}`, decision: "reject", notes: "Too costly", seenAmount: 120000 })).ok).toBe(true);
    expect(reject.calls.rpc).toHaveLength(1);
    const correction = fake({ request: { ...MEAL, status: "awaiting_finance", meal_correction_pending: true, service_provider_id: "v1" }, review: { decision: "returned" } });
    expect((await decideProcurementReview(correction.client, { key: `provider_submission_requests:${ID}`, decision: "reject", notes: "No", seenAmount: 120000 })).ok).toBe(false);
    expect(correction.calls.rpc).toHaveLength(0);
  });

  it("reports the routine's refusal as not saved, and an unconfirmed notice as saved but not confirmed", async () => {
    const refused = fake({ request: APPROVAL }, { ok: false, error: "Not allowed to review requests" });
    expect(await decideProcurementReview(refused.client, { key: `approval_requests:${ID}`, decision: "clear", seenAmount: 85000 })).toEqual({ ok: false, message: "Not allowed to review requests" });
    expect(refused.calls.notices).toHaveLength(0);
    const quiet = fake({ request: APPROVAL }, { ok: true }, { ok: false, error: "x" });
    const answer = await decideProcurementReview(quiet.client, { key: `approval_requests:${ID}`, decision: "reject", notes: "Already in store", seenAmount: 85000 });
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("could not confirm");
  });

  it("refuses a request that no longer exists", async () => {
    const { client } = fake({ request: null });
    await expect(decideProcurementReview(client, { key: `approval_requests:${ID}`, decision: "clear", seenAmount: 1 })).rejects.toMatchObject({ status: 404 });
  });
});
