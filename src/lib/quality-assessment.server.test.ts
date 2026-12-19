import { describe, expect, it } from "vitest";

import { checkAssessment, saveAssessment } from "./quality-assessment.server";

// A stand-in for the database that answers each table with fixed rows and records every write, so the test can
// read exactly what a save would send without touching real records.
function fakeDatabase(options: { role: string; permissions: string[]; existing?: Record<string, unknown>[]; status?: string }) {
  const writes: { kind: string; target: string; value: unknown }[] = [];
  const rows: Record<string, Record<string, unknown>[]> = {
    employees: [
      {
        name: "Practice Assessor",
        email: "practice@example.com",
        department: "Quality",
        role: options.role,
        disabled: false,
        status: "Active",
        position: "Quality Controller",
        permissions: options.permissions,
      },
    ],
    coffee_records: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        date: "2026-12-18",
        kilograms: 250,
        bags: 4,
        supplier_id: null,
        supplier_name: "Practice Supplier",
        coffee_type: "arabica",
        batch_number: "20261218001",
        status: options.status ?? "pending",
      },
    ],
    quality_assessments: options.existing ?? [],
    quality_sampling_orders: [],
  };
  const query = (table: string) => {
    const result = () => ({ data: rows[table] ?? [], error: null });
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "ilike", "order", "limit", "is", "not"]) chain[method] = () => chain;
    chain["maybeSingle"] = () => Promise.resolve({ data: (rows[table] ?? [])[0] ?? null, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve);
    chain["update"] = (value: unknown) => {
      writes.push({ kind: "update", target: table, value });
      return { eq: () => Promise.resolve({ error: null }) };
    };
    chain["insert"] = (value: unknown) => {
      writes.push({ kind: "insert", target: table, value });
      return Promise.resolve({ error: null });
    };
    return chain;
  };
  const client = {
    from: query,
    rpc: (name: string, args: unknown) => {
      if (name === "user_has_permission") return Promise.resolve({ data: true, error: null });
      if (name === "is_current_user_admin") return Promise.resolve({ data: false, error: null });
      writes.push({ kind: "rpc", target: name, value: args });
      return Promise.resolve({ data: { id: "a1", assessment_ref: "QA-2612-0009" }, error: null });
    },
    functions: {
      invoke: (name: string, value: unknown) => {
        writes.push({ kind: "invoke", target: name, value });
        return Promise.resolve({ data: { ok: true }, error: null });
      },
    },
  };
  return { client: client as never, writes };
}

const QUALITY = ["Quality Control", "Quality Control:create", "Quality Control:edit"];
const readings = {
  deliveryId: "11111111-1111-4111-8111-111111111111",
  referencePrice: 14000,
  moisture: 15,
  group1: 7.6,
  group2: 11.8,
  below12: 1.6,
  pods: 0.6,
};

describe("saving an assessment from the phone", () => {
  it("saves the price worked out on the server and sends an ordinary assessor's work for approval", async () => {
    const { client, writes } = fakeDatabase({ role: "User", permissions: QUALITY });
    const check = await checkAssessment(client, "u1", readings);
    expect(check.ok).toBe(true);
    const price = check.result?.pricePerKg ?? 0;
    expect(price).toBeGreaterThan(14000);
    expect(check.result?.total).toBeCloseTo(price * 250, 6);
    expect(check.result?.route).toBe("approval");
    expect(writes).toEqual([]);

    const saved = await saveAssessment(client, "u1", { ...readings, confirmedPricePerKg: price, formNumber: "GAC QA 0007" });
    expect(saved).toEqual({
      ok: true,
      message: "Batch 20261218001 sent to the Head of Quality for approval. Write QA-2612-0009 on the paper form.",
      reference: "QA-2612-0009",
    });
    expect(writes.map((write) => `${write.kind}:${write.target}`)).toEqual([
      "rpc:insert_quality_assessment",
      "update:coffee_records",
      "update:coffee_records",
      "insert:notifications",
      "invoke:teams-notify",
    ]);
    const sent = (writes[0]?.value as { assessment_data: Record<string, unknown> }).assessment_data;
    expect(sent).toMatchObject({
      store_record_id: readings.deliveryId,
      batch_number: "20261218001",
      moisture: 15,
      group1_defects: 7.6,
      husks: 0,
      status: "pending_quality_manager",
      suggested_price: price,
      final_price: price,
      reject_final: false,
      assessed_by: "Practice Assessor",
      system_assessment_by: "Practice Assessor",
      form_number: "GAC QA 0007",
      sampling_order_id: null,
    });
    expect((writes[1]?.value as { status: string }).status).toBe("AWAITING_PRICING");
    expect((writes[2]?.value as { status: string }).status).toBe("assessed");
  });

  it("makes a head of Quality's assessment final", async () => {
    const { client, writes } = fakeDatabase({ role: "Quality Manager", permissions: QUALITY });
    const check = await checkAssessment(client, "u1", readings);
    expect(check.result?.route).toBe("finance");
    const saved = await saveAssessment(client, "u1", { ...readings, confirmedPricePerKg: check.result?.pricePerKg ?? 0 });
    expect(saved.message).toContain("approved and released to Finance");
    expect((writes[0]?.value as { assessment_data: { status: string } }).assessment_data.status).toBe("approved");
  });

  it("saves a rejected lot with no price", async () => {
    const { client, writes } = fakeDatabase({ role: "User", permissions: QUALITY });
    const saved = await saveAssessment(client, "u1", { ...readings, moisture: 19, confirmedPricePerKg: 0 });
    expect(saved.ok).toBe(true);
    expect(saved.message).toContain("saved as rejected");
    const sent = (writes[0]?.value as { assessment_data: Record<string, unknown> }).assessment_data;
    expect(sent).toMatchObject({ status: "rejected", final_price: 0, suggested_price: 0, reject_final: true });
    expect((writes[2]?.value as { status: string }).status).toBe("QUALITY_REJECTED");
    // A rejection sends no approval notice.
    expect(writes.some((write) => write.target === "notifications")).toBe(false);
  });

  it("writes nothing when the confirmed price is not the one worked out", async () => {
    const { client, writes } = fakeDatabase({ role: "User", permissions: QUALITY });
    const saved = await saveAssessment(client, "u1", { ...readings, confirmedPricePerKg: 20000 });
    expect(saved.ok).toBe(false);
    expect(writes).toEqual([]);
  });

  it("writes nothing for a delivery that already has an assessment or is no longer waiting", async () => {
    const assessed = fakeDatabase({
      role: "User",
      permissions: QUALITY,
      existing: [{ id: "x", status: "approved", store_record_id: readings.deliveryId, system_assessment_by: "Someone Else", date_assessed: "2026-12-01", moisture: 12, group1_defects: 0, group2_defects: 0, assessment_ref: "QA-1" }],
    });
    const refused = await saveAssessment(assessed.client, "u1", { ...readings, confirmedPricePerKg: 1 });
    expect(refused).toEqual({ ok: false, message: "This delivery already has an assessment (Approved).", reference: null });
    expect(assessed.writes).toEqual([]);

    const moved = fakeDatabase({ role: "User", permissions: QUALITY, status: "inventory" });
    expect((await saveAssessment(moved.client, "u1", { ...readings, confirmedPricePerKg: 1 })).ok).toBe(false);
    expect(moved.writes).toEqual([]);
  });

  it("refuses staff who may only view", async () => {
    const { client, writes } = fakeDatabase({ role: "User", permissions: ["Quality Control:view"] });
    await expect(saveAssessment(client, "u1", { ...readings, confirmedPricePerKg: 1 })).rejects.toMatchObject({ status: 403 });
    expect(writes).toEqual([]);
  });
});
