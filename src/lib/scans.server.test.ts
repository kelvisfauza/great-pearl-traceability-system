import { describe, expect, it } from "vitest";

import { fileDispatchReport, recordDispatch } from "./dispatch.server";
import { finishScan, startScan } from "./scans.server";

const ID = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-12-21T09:00:00Z");
const access = {
  canConfirm: false,
  canRecord: true,
  name: "Practice Store",
  email: "store@x.com",
};
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);

// A stand-in for the database and file storage: one record of each kind, every write and upload recorded.
function fake(
  options: {
    sale?: Record<string, unknown>;
    form?: Record<string, unknown>;
    bytes?: Uint8Array;
    arrived?: boolean;
    recent?: boolean;
    updates?: number;
  } = {},
) {
  const writes: { table: string; kind: string; value: unknown }[] = [];
  const removed: string[] = [];
  const signed: string[] = [];
  const rows: Record<string, Record<string, unknown>> = {
    sales_transactions: {
      id: ID,
      date: "2026-12-21",
      customer: "Practice Buyer",
      grn_file_url: null,
      grn_file_name: null,
      ...options.sale,
    },
    dispatch_monitoring_forms: {
      id: ID,
      form_number: "GAC-DM-2612-0004",
      dispatch_date: "2026-12-21",
      vehicle_registrations: "UAX 123X",
      total_weight_store: 12_000,
      bags_loaded: 200,
      status: "dispatched",
      attachment_path: null,
      ...options.form,
    },
    store_clearance_forms: {
      id: ID,
      form_number: "CL-1",
      destination_buyer: "Practice Buyer",
      attachments: [],
    },
    employees: {
      name: "Practice Store",
      email: "store@x.com",
      department: "Store",
      role: "User",
      disabled: false,
      status: "Active",
    },
  };
  const from = (table: string) => {
    let wrote: string | null = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "neq", "is", "gte", "limit", "order"])
      chain[method] = () => chain;
    chain["update"] = (value: unknown) => (
      (wrote = "update"),
      writes.push({ table, kind: "update", value }),
      chain
    );
    chain["insert"] = (value: unknown) => (
      (wrote = "insert"),
      writes.push({ table, kind: "insert", value }),
      chain
    );
    chain["maybeSingle"] = () =>
      Promise.resolve({ data: rows[table] ?? null, error: null });
    chain["single"] = () =>
      Promise.resolve({
        data: { form_number: "GAC-DM-2612-0005" },
        error: null,
      });
    chain["then"] = (resolve: (value: unknown) => unknown) => {
      const data =
        wrote === "update"
          ? (options.updates ?? 1) > 0
            ? [{ id: ID }]
            : []
          : wrote === "insert"
            ? null
            : options.recent
              ? [{ form_number: "GAC-DM-2612-0004" }]
              : [];
      return Promise.resolve({ data, error: null }).then(resolve);
    };
    return chain;
  };
  const rpc = (name: string) =>
    Promise.resolve({
      data:
        name === "next_dispatch_monitoring_form_number"
          ? "GAC-DM-2612-0005"
          : true,
      error: null,
    });
  const storage = {
    from: () => ({
      createSignedUploadUrl: (path: string) => (
        signed.push(path),
        Promise.resolve({
          data: { signedUrl: `https://upload/${path}` },
          error: null,
        })
      ),
      download: () =>
        Promise.resolve(
          options.arrived === false
            ? { data: null, error: { message: "not found" } }
            : {
                data: {
                  arrayBuffer: () =>
                    Promise.resolve((options.bytes ?? JPG).buffer),
                },
                error: null,
              },
        ),
      remove: (paths: string[]) => (
        removed.push(...paths),
        Promise.resolve({ data: null, error: null })
      ),
    }),
  };
  return { client: { from, rpc, storage } as never, writes, removed, signed };
}

describe("scanning a document from the phone", () => {
  it("gives a sale's document a one-time address in the sale's own place, and refuses a second document", async () => {
    const empty = fake();
    expect(
      await startScan(
        empty.client,
        "u",
        {
          target: "sale",
          id: ID,
          name: "note.jpg",
          mime: "image/jpeg",
          bytes: 2000,
        },
        now,
      ),
    ).toEqual({
      ok: true,
      message: "Ready.",
      uploadUrl: `https://upload/grn/${ID}-grn.jpg`,
      path: `grn/${ID}-grn.jpg`,
    });
    const full = fake({ sale: { grn_file_url: "grn/old.pdf" } });
    expect(
      (
        await startScan(
          full.client,
          "u",
          {
            target: "sale",
            id: ID,
            name: "note.jpg",
            mime: "image/jpeg",
            bytes: 2000,
          },
          now,
        )
      ).ok,
    ).toBe(false);
    expect(full.signed).toHaveLength(0);
    expect(
      (
        await startScan(
          empty.client,
          "u",
          {
            target: "sale",
            id: ID,
            name: "x.zip",
            mime: "application/zip",
            bytes: 2000,
          },
          now,
        )
      ).message,
    ).toMatch(/photo/);
  });

  it("attaches only a file that arrived in that record's place and really is a photo or PDF", async () => {
    const good = fake();
    expect(
      await finishScan(
        good.client,
        "u",
        {
          target: "sale",
          id: ID,
          path: `grn/${ID}-grn.jpg`,
          name: "delivery note.jpg",
        },
        now,
      ),
    ).toEqual({
      ok: true,
      message: "delivery note.jpg attached to Sale to Practice Buyer.",
    });
    expect(good.writes).toEqual([
      {
        table: "sales_transactions",
        kind: "update",
        value: {
          grn_file_url: `grn/${ID}-grn.jpg`,
          grn_file_name: "delivery note.jpg",
        },
      },
    ]);

    const elsewhere = fake();
    expect(
      (
        await finishScan(
          elsewhere.client,
          "u",
          {
            target: "sale",
            id: ID,
            path: "grn/someone-else-grn.jpg",
            name: "a.jpg",
          },
          now,
        )
      ).ok,
    ).toBe(false);
    expect(elsewhere.writes).toHaveLength(0);

    const missing = fake({ arrived: false });
    expect(
      (
        await finishScan(
          missing.client,
          "u",
          { target: "sale", id: ID, path: `grn/${ID}-grn.jpg`, name: "a.jpg" },
          now,
        )
      ).message,
    ).toMatch(/did not finish uploading/);

    const program = fake({ bytes: EXE });
    expect(
      (
        await finishScan(
          program.client,
          "u",
          { target: "sale", id: ID, path: `grn/${ID}-grn.jpg`, name: "a.jpg" },
          now,
        )
      ).message,
    ).toMatch(/not a photo or a PDF/);
    expect(program.removed).toEqual([`grn/${ID}-grn.jpg`]);
    expect(program.writes).toHaveLength(0);

    const refusedByRecord = fake({ updates: 0 });
    expect(
      (
        await finishScan(
          refusedByRecord.client,
          "u",
          {
            target: "clearance",
            id: ID,
            path: `clearance-forms/${ID}/5-a.jpg`,
            name: "a.jpg",
          },
          now,
        )
      ).ok,
    ).toBe(false);
    expect(refusedByRecord.removed).toEqual([`clearance-forms/${ID}/5-a.jpg`]);
  });

  it("marks a scanned dispatch record as scanned", async () => {
    const { client, writes } = fake();
    await finishScan(
      client,
      "u",
      {
        target: "monitoring",
        id: ID,
        path: "dispatch-forms/GAC-DM-2612-0004_5.jpg",
        name: "form.jpg",
      },
      now,
    );
    expect(writes[0]?.value).toMatchObject({
      attachment_path: "dispatch-forms/GAC-DM-2612-0004_5.jpg",
      status: "scanned",
    });
  });
});

describe("dispatch records and reports from the phone", () => {
  const record = {
    date: "2026-12-21",
    vehicle: "uax 123x",
    driver: "Practice Driver",
    traceable: true,
  };
  const report = {
    id: ID,
    storeKilograms: 12_000,
    location: "Kasese",
    buyer: "Practice Buyer",
    coffeeType: "Robusta",
    buyerBags: 200,
    buyerKg: 11_940,
    qualityChecked: false,
    bagsDeducted: 0,
    deductedKg: 0,
    reasons: [],
  };

  it("records a dispatch once with the next form number", async () => {
    const { client, writes } = fake();
    expect(await recordDispatch(client, access, record, now)).toEqual({
      ok: true,
      message: "Dispatch recorded as GAC-DM-2612-0005.",
    });
    expect(writes).toHaveLength(1);
    const twice = fake({ recent: true });
    expect(
      (await recordDispatch(twice.client, access, record, now)).message,
    ).toMatch(/already saved as GAC-DM-2612-0004/);
    expect(twice.writes).toHaveLength(0);
    const viewer = fake();
    expect(
      (
        await recordDispatch(
          viewer.client,
          { ...access, canRecord: false },
          record,
          now,
        )
      ).ok,
    ).toBe(false);
    expect(viewer.writes).toHaveLength(0);
  });

  it("files one report per dispatch and refuses a changed store weight", async () => {
    const { client, writes } = fake();
    expect(await fileDispatchReport(client, access, report)).toEqual({
      ok: true,
      message: "Dispatch report filed for GAC-DM-2612-0004.",
    });
    expect(writes.map((write) => `${write.table}:${write.kind}`)).toEqual([
      "dispatch_monitoring_forms:update",
      "eudr_dispatch_reports:insert",
    ]);
    const filed = fake({ form: { status: "filed" } });
    expect(
      (await fileDispatchReport(filed.client, access, report)).message,
    ).toMatch(/already has its dispatch report/);
    expect(filed.writes).toHaveLength(0);
    const changed = fake();
    expect(
      (
        await fileDispatchReport(changed.client, access, {
          ...report,
          storeKilograms: 11_000,
        })
      ).message,
    ).toMatch(/changed since you opened it/);
    expect(changed.writes).toHaveLength(0);
    const raced = fake({ updates: 0 });
    expect((await fileDispatchReport(raced.client, access, report)).ok).toBe(
      false,
    );
    expect(raced.writes.map((write) => write.table)).toEqual([
      "dispatch_monitoring_forms",
    ]);
  });
});
