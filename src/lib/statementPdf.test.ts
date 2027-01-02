import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { buildStatementPdf, periodDays, statementLines, statementPages, statementPrice, type StatementEntry } from "./statementPdf";

const entry = (id: string, at: string, amount: number): StatementEntry => ({ id, created_at: at, entry_type: amount >= 0 ? "DEPOSIT" : "WITHDRAWAL", amount, reference: null, metadata: {} });

describe("phone wallet statement", () => {
  it("costs UGX 500 per page", () => {
    expect(statementPrice(0)).toEqual({ pages: 1, fee: 500 });
    expect(statementPrice(28)).toEqual({ pages: 1, fee: 500 });
    expect(statementPrice(29)).toEqual({ pages: 2, fee: 1000 });
    expect(statementPrice(28 + 34)).toEqual({ pages: 2, fee: 1000 });
    expect(statementPrice(28 + 35)).toEqual({ pages: 3, fee: 1500 });
  });

  it("uses Uganda days for the period", () => {
    // 22:30 UTC on 31 Dec is already 1 Jan in Uganda.
    const now = new Date("2026-12-31T22:30:00Z");
    expect(periodDays("this_month", now)).toEqual({ from: "2027-01-01", to: "2027-01-01" });
    expect(periodDays("last_month", now)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodDays("last_3_months", now)).toEqual({ from: "2026-11-01", to: "2027-01-01" });
  });

  it("carries the balance in from before the period and leaves out later days", () => {
    const result = statementLines(
      [entry("a", "2026-11-10T08:00:00Z", 10_000), entry("b", "2026-12-02T08:00:00Z", 5_000), entry("b", "2026-12-02T08:00:00Z", 5_000), entry("c", "2026-12-05T08:00:00Z", -2_000), entry("d", "2027-01-03T08:00:00Z", 900)],
      "2026-12-01",
      "2026-12-31",
    );
    expect(result).toMatchObject({ opening: 10_000, moneyIn: 5_000, moneyOut: 2_000, closing: 13_000 });
    expect(result.lines.map((line) => line.balanceAfter)).toEqual([15_000, 13_000]);
  });

  it("shows the original December debit and the January restoration with the correct carried balance", () => {
    const entries = [
      entry("opening", "2026-12-30T08:00:00Z", 5000),
      {...entry("failed", "2026-12-31T08:00:00Z", -50000), metadata: {description: "Failed withdrawal (reversed)"}},
      {...entry("fee", "2026-12-31T08:00:00Z", -1000), entry_type: "FEE"},
      {...entry("reversal", "2027-01-02T08:00:00Z", 51000), entry_type: "REVERSAL", metadata: {description: "Failed withdrawal reversal"}},
    ];
    expect(statementLines(entries, "2026-12-01", "2026-12-31")).toMatchObject({closing: -46000, moneyOut: 51000});
    const january = statementLines(entries, "2027-01-01", "2027-01-02");
    expect(january).toMatchObject({opening: -46000, closing: 5000, moneyIn: 51000, moneyOut: 0});
    expect(january.lines[0]?.title).toBe("Failed withdrawal reversal");
  });

  it("draws exactly the number of pages it charges for", async () => {
    for (const count of [0, 28, 29, 70]) {
      const entries = Array.from({ length: count }, (_, i) => entry(`e${i}`, `2026-12-${String(1 + (i % 28)).padStart(2, "0")}T08:00:${String(i % 60).padStart(2, "0")}Z`, i % 2 ? -500 : 1_000));
      const statement = statementLines(entries, "2026-12-01", "2026-12-31");
      const bytes = await buildStatementPdf({ name: "Practice Person", walletAccount: "GAC-0001", from: "2026-12-01", to: "2026-12-31", madeAt: new Date("2026-12-31T09:00:00Z"), verificationCode: "GPCF-DOC-2026-ABC234", verificationUrl: "https://greatpearlcoffeesystem.site/verify/GPCF-DOC-2026-ABC234", statement });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(statementPages(count));
    }
  });
});
