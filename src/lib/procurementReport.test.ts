import { describe, expect, it } from "vitest";

import { reportOutcome, reportProblem, reportRow } from "./procurementReport";

describe("daily procurement report", () => {
  it("needs observations", () => {
    expect(reportProblem({ observations: "   " })).toBe("Describe what you observed today.");
    expect(reportProblem({ observations: "Quiet day" })).toBeNull();
  });

  it("saves trimmed notes and leaves empty ones empty", () => {
    expect(
      reportRow({ suppliersVisited: 3, kilogramsPurchased: 1240.5, averagePrice: 14800, observations: " Good cherries ", issues: "  ", planNextDay: " Visit Bukonzo " }),
    ).toEqual({
      suppliers_visited: 3,
      kilograms_purchased: 1240.5,
      average_price: 14800,
      deliveries_expected: null,
      issues: null,
      observations: "Good cherries",
      actions_taken: null,
      plan_next_day: "Visit Bukonzo",
      market_notes: null,
    });
  });

  it("says whether the admins were emailed", () => {
    expect(reportOutcome({ ok: true, sent: 4 })).toEqual({ emailed: true, message: "Report filed and sent to 4 admin emails for review." });
    expect(reportOutcome({ ok: false, error: "No admin recipients found" }).emailed).toBe(false);
    expect(reportOutcome(null).message).toBe("Report saved, but the email could not be sent. Administration can still view it.");
  });
});
