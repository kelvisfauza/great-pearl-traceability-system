import { describe, expect, it } from "vitest";

import {
  dispatchRecordProblem,
  dispatchRecordRow,
  dispatchReportProblem,
  dispatchReportRow,
  scanKind,
  scanPath,
  scanPathBelongs,
  scanProblem,
  weightGap,
} from "./dispatchEntry";

const record = {
  date: "2026-12-21",
  vehicle: " uax 123x ",
  driver: "Practice Driver",
  traceable: true,
  netKg: 12_000,
  bags: 200,
};
const who = { name: "Practice Store", email: "store@x.com" };
const form = {
  form_number: "GAC-DM-2612-0004",
  dispatch_date: "2026-12-21",
  vehicle_registrations: "UAX 123X",
  total_weight_store: 12_000,
  bags_loaded: 200,
  batch_references: "B1",
  traceability_confirmed: true,
  quality_analysis_attached: false,
  attachment_path: null,
  attachment_name: null,
  status: "dispatched",
};
const report = {
  location: "Kasese",
  buyer: "Practice Buyer",
  coffeeType: "Robusta",
  buyerBags: 200,
  buyerKg: 11_940,
  qualityChecked: true,
  bagsDeducted: 0,
  deductedKg: 0,
  reasons: [] as string[],
};

describe("dispatch records from the phone", () => {
  it("needs the truck and the driver, as on the website", () => {
    expect(dispatchRecordProblem(record)).toBeNull();
    expect(dispatchRecordProblem({ ...record, vehicle: " " })).toMatch(
      /number plate/,
    );
    expect(dispatchRecordProblem({ ...record, driver: "" })).toMatch(/driver/);
    expect(dispatchRecordProblem({ ...record, date: "2026-13-01" })).toMatch(
      /date/,
    );
    expect(dispatchRecordProblem({ ...record, netKg: -1 })).toMatch(/weight/);
  });

  it("saves the website's row", () => {
    expect(dispatchRecordRow(record, who, "GAC-DM-2612-0004")).toMatchObject({
      form_number: "GAC-DM-2612-0004",
      status: "dispatched",
      vehicle_registrations: "UAX 123X",
      driver_name: "Practice Driver",
      net_weight: 12_000,
      total_weight_store: 12_000,
      bags_loaded: 200,
      created_by: "store@x.com",
      traceability_confirmed: true,
      destination_buyer: null,
    });
  });

  it("files one report per dispatch record, with the buyer's figures and reasons for any deduction", () => {
    expect(dispatchReportProblem(form, report)).toBeNull();
    expect(dispatchReportProblem({ ...form, status: "filed" }, report)).toMatch(
      /already has its dispatch report/,
    );
    expect(dispatchReportProblem(form, { ...report, buyerKg: 0 })).toMatch(
      /buyer measured/,
    );
    expect(dispatchReportProblem(form, { ...report, deductedKg: 60 })).toMatch(
      /why the buyer deducted/,
    );
    expect(
      dispatchReportProblem(form, {
        ...report,
        deductedKg: 60,
        reasons: ["Made up"],
      }),
    ).toMatch(/from the list/);
    expect(
      dispatchReportProblem(form, {
        ...report,
        deductedKg: 60,
        reasons: ["Moisture"],
      }),
    ).toBeNull();
    expect(weightGap(12_000, 11_940)).toBe(60);
    const row = dispatchReportRow(form, report, who);
    expect(row.buyer_verification).toEqual([
      {
        truck_number: 1,
        buyer_bags_count: 200,
        buyer_weight: 11_940,
        store_weight: 12_000,
        difference: -60,
      },
    ]);
    expect(row.trucks[0]).toMatchObject({
      truck_number: "UAX 123X",
      total_weight_store: 12_000,
      total_bags_loaded: 200,
    });
    expect(row.status).toBe("submitted");
  });
});

describe("scanned documents", () => {
  it("accepts photos and PDFs up to 10 MB only", () => {
    expect(scanProblem({ mime: "image/jpeg", bytes: 500_000 })).toBeNull();
    expect(
      scanProblem({ mime: "application/pdf", bytes: 10 * 1024 * 1024 }),
    ).toBeNull();
    expect(
      scanProblem({ mime: "application/pdf", bytes: 10 * 1024 * 1024 + 1 }),
    ).toMatch(/10 MB/);
    expect(scanProblem({ mime: "application/zip", bytes: 10 })).toMatch(
      /photo/,
    );
    expect(scanProblem({ mime: "image/png", bytes: 0 })).toMatch(/empty/);
  });

  it("tells what a file really is from its first bytes", () => {
    expect(scanKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(scanKind(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe(
      "pdf",
    );
    expect(scanKind(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });

  it("keeps each record's scans in its own folder", () => {
    const sale = scanPath(
      "sale",
      "s1",
      { name: "x.pdf", mime: "application/pdf" },
      5,
    );
    expect(sale).toBe("grn/s1-grn.pdf");
    expect(
      scanPath(
        "clearance",
        "c1",
        { name: "my scan?.jpg", mime: "image/jpeg" },
        5,
      ),
    ).toBe("clearance-forms/c1/5-my_scan_.jpg");
    expect(scanPathBelongs("sale", "s1", sale)).toBe(true);
    expect(scanPathBelongs("sale", "s2", sale)).toBe(false);
    expect(
      scanPathBelongs("clearance", "c1", "clearance-forms/c1/../c2/x.jpg"),
    ).toBe(false);
  });
});
