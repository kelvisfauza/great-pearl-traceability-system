// Rules for the daily procurement report, as the website's Daily Comprehensive Report form applies them:
// observations are required, missing figures count as zero and empty notes are saved as empty.

export interface ReportEntry {
  suppliersVisited: number;
  kilogramsPurchased: number;
  averagePrice: number;
  observations: string;
  issues?: string | undefined;
  actionsTaken?: string | undefined;
  deliveriesExpected?: string | undefined;
  marketNotes?: string | undefined;
  planNextDay?: string | undefined;
}

/** Why a report cannot be filed, or null when it can. */
export function reportProblem(entry: Pick<ReportEntry, "observations">): string | null {
  return entry.observations.trim() ? null : "Describe what you observed today.";
}

const note = (text: string | undefined) => text?.trim() || null;

/** The saved columns for a report. */
export function reportRow(entry: ReportEntry) {
  return {
    suppliers_visited: entry.suppliersVisited,
    kilograms_purchased: entry.kilogramsPurchased,
    average_price: entry.averagePrice,
    deliveries_expected: note(entry.deliveriesExpected),
    issues: note(entry.issues),
    observations: entry.observations.trim(),
    actions_taken: note(entry.actionsTaken),
    plan_next_day: note(entry.planNextDay),
    market_notes: note(entry.marketNotes),
  };
}

/** What to tell the person once the report is saved, from the email service's answer. */
export function reportOutcome(answer: { ok?: boolean; sent?: number; error?: string } | null) {
  if (answer?.ok === true) {
    const sent = Number(answer.sent) || 0;
    return {
      emailed: true,
      message: `Report filed and sent to ${sent} admin ${sent === 1 ? "email" : "emails"} for review.`,
    };
  }
  return {
    emailed: false,
    message: "Report saved, but the email could not be sent. Administration can still view it.",
  };
}
