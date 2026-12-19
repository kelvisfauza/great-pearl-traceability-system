import { describe, expect, it } from "vitest";

import { assessmentApprovals, decideApproval } from "./quality-approval.server";

const ID = "55555555-5555-4555-8555-555555555555";

// A stand-in for the database that answers each table with fixed rows and records every write, so the test can
// read exactly what a decision would send without touching real records.
function fakeDatabase(options: {
  role?: string;
  assessment?: Record<string, unknown>;
  // What the guarded save finds: one row when the assessment was still waiting, none when someone got there first.
  saved?: number;
  logged?: boolean;
}) {
  const writes: { kind: string; target: string; value: unknown; filters: string[] }[] = [];
  const assessment = {
    id: ID,
    batch_number: "20261218001",
    store_record_id: "11111111-1111-4111-8111-111111111111",
    status: "pending_quality_manager",
    qm_action: null,
    qm_reviewed_by: null,
    qm_original_price: 15500,
    suggested_price: 15500,
    final_price: 15500,
    quality_note: "Standard price",
    system_assessment_by: "Practice Assessor",
    date_assessed: "2026-12-18",
    created_at: "2026-12-18T08:00:00Z",
    moisture: 15,
    reject_final: false,
    ...options.assessment,
  };
  const rows: Record<string, Record<string, unknown>[]> = {
    employees: [
      {
        name: "Practice Head",
        email: "head@example.com",
        department: "Quality",
        role: options.role ?? "Quality Manager",
        disabled: false,
        status: "Active",
        position: "Quality",
        permissions: ["Quality Control:view", "Quality Control:approve"],
      },
    ],
    quality_assessments: [assessment],
    quality_manager_approvals: options.logged ? [{ id: "l1", batch_number: "20261218001", action: "approved", created_at: "2026-12-18T09:00:00Z" }] : [],
    coffee_records: [{ id: "11111111-1111-4111-8111-111111111111", supplier_id: null, supplier_name: "Practice Supplier", coffee_type: "arabica", kilograms: 250, bags: 4 }],
    suppliers: [],
  };
  const query = (table: string) => {
    let write: (typeof writes)[number] | null = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "limit", "is"])
      chain[method] = (...args: unknown[]) => {
        if (write && method !== "select") write.filters.push(`${method}:${String(args[0])}`);
        return chain;
      };
    const result = () => {
      if (!write) return { data: rows[table] ?? [], count: (rows[table] ?? []).length, error: null };
      return { data: Array.from({ length: options.saved ?? 1 }, () => ({ id: ID })), error: null };
    };
    chain["maybeSingle"] = () => Promise.resolve({ data: (rows[table] ?? [])[0] ?? null, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve);
    chain["update"] = (value: unknown) => {
      write = { kind: "update", target: table, value, filters: [] };
      writes.push(write);
      return chain;
    };
    chain["insert"] = (value: unknown) => {
      writes.push({ kind: "insert", target: table, value, filters: [] });
      return Promise.resolve({ error: null });
    };
    return chain;
  };
  const client = {
    from: query,
    rpc: (name: string) => Promise.resolve({ data: name === "user_has_permission", error: null }),
  };
  return { client: client as never, writes };
}

describe("the Head of Quality's decision from the phone", () => {
  it("approves at the submitted price, only while the assessment is still waiting", async () => {
    const { client, writes } = fakeDatabase({});
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15500, seenPricePerKg: 15500 });
    expect(result).toEqual({ ok: true, message: "Batch 20261218001 approved at UGX 15,500 per kg and released to Finance." });
    expect(writes.map((write) => `${write.kind}:${write.target}`)).toEqual(["update:quality_assessments", "insert:quality_manager_approvals"]);
    expect(writes[0]?.value).toMatchObject({ status: "approved", qm_action: "approved", final_price: 15500, suggested_price: 15500, qm_original_price: 15500, qm_reviewed_by: "Practice Head" });
    expect(writes[0]?.filters).toEqual([`eq:id`, "in:status", "is:qm_action"]);
    expect(writes[1]?.value).toEqual({
      assessment_id: ID,
      batch_number: "20261218001",
      action: "approved",
      reviewer_email: "head@example.com",
      reviewer_name: "Practice Head",
      original_price: 15500,
      approved_price: 15500,
      notes: null,
    });
  });

  it("records a changed price as adjusted and keeps the submitted one", async () => {
    const { client, writes } = fakeDatabase({});
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15000, seenPricePerKg: 15500, notes: "Slightly wet" });
    expect(result.message).toBe("Batch 20261218001 approved at UGX 15,000 per kg, changed from UGX 15,500, and released to Finance.");
    expect(writes[0]?.value).toMatchObject({ qm_action: "adjusted", final_price: 15000, qm_original_price: 15500, qm_notes: "Slightly wet" });
    expect(writes[1]?.value).toMatchObject({ action: "adjusted", original_price: 15500, approved_price: 15000 });
  });

  it("rejects with a reason, saves no price and sends the delivery to the rejected lots", async () => {
    const { client, writes } = fakeDatabase({});
    expect(await decideApproval(client, "u1", { assessmentId: ID, decision: "reject", seenPricePerKg: 15500 })).toEqual({ ok: false, message: "Give a reason for the rejection." });
    expect(writes).toEqual([]);
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "reject", seenPricePerKg: 15500, notes: "Too wet" });
    expect(result.ok).toBe(true);
    expect(writes.map((write) => `${write.kind}:${write.target}`)).toEqual(["update:quality_assessments", "update:coffee_records", "insert:quality_manager_approvals"]);
    expect(writes[0]?.value).toMatchObject({ status: "rejected", reject_final: true, final_price: 0, qm_action: "rejected", qm_notes: "Too wet" });
    expect(writes[1]?.value).toEqual({ status: "QUALITY_REJECTED" });
    expect(writes[2]?.value).toMatchObject({ action: "rejected", approved_price: null });
  });

  it("refuses when someone else has already reviewed it, and writes nothing", async () => {
    const { client, writes } = fakeDatabase({ assessment: { status: "approved", qm_action: "approved", qm_reviewed_by: "Another Head" } });
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15500, seenPricePerKg: 15500 });
    expect(result).toEqual({ ok: false, message: "Batch 20261218001 has already been reviewed by Another Head (Approved)." });
    expect(writes).toEqual([]);
  });

  it("writes no approval record when the save found the assessment no longer waiting", async () => {
    const { client, writes } = fakeDatabase({ saved: 0 });
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15500, seenPricePerKg: 15500 });
    expect(result.ok).toBe(false);
    expect(writes.map((write) => write.target)).toEqual(["quality_assessments"]);
  });

  it("answers the same decision sent twice as already saved, without approving again", async () => {
    const { client, writes } = fakeDatabase({ assessment: { status: "approved", qm_action: "approved", qm_reviewed_by: "Practice Head" }, logged: true });
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15500, seenPricePerKg: 15500 });
    expect(result).toEqual({ ok: true, message: "The review of batch 20261218001 was already saved." });
    expect(writes).toEqual([]);
  });

  it("refuses when the submitted price changed after the reviewer opened it", async () => {
    const { client, writes } = fakeDatabase({});
    const result = await decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15000, seenPricePerKg: 15000 });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("has changed to UGX 15,500");
    expect(writes).toEqual([]);
  });

  it("refuses Quality staff who are not a head, and shows them no list", async () => {
    const { client, writes } = fakeDatabase({ role: "User" });
    await expect(decideApproval(client, "u1", { assessmentId: ID, decision: "approve", pricePerKg: 15500, seenPricePerKg: 15500 })).rejects.toMatchObject({ status: 403 });
    expect(await assessmentApprovals(client, "u1")).toEqual({ canApprove: false, waiting: [], reviewed: [] });
    expect(writes).toEqual([]);
  });

  it("lists a waiting assessment with its delivery and submitted price", async () => {
    const { client } = fakeDatabase({});
    const list = await assessmentApprovals(client, "u1");
    expect(list.canApprove).toBe(true);
    expect(list.waiting[0]).toMatchObject({ batchNumber: "20261218001", supplier: "Practice Supplier", coffeeType: "Arabica", kilograms: 250, submittedPricePerKg: 15500, assessedBy: "Practice Assessor" });
  });
});
