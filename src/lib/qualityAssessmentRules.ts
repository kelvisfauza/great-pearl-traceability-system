// Rules for entering a Quality assessment from the phone. They follow the website's Quality Control page:
// who may enter one, what gets saved for each coffee type, and where the assessment goes next.
import { isRobustaCoffee } from "./assessmentPayload";
import { arabicaAssessmentResults, robustaAssessmentResults } from "./assessmentPricing";
import { coffeeRejectionReason } from "./coffeeRejectionRules";

export interface StaffForQuality {
  role: string | null;
  position?: string | null;
  permissions?: string[] | null;
}

const lower = (text: string | null | undefined) => (text ?? "").trim().toLowerCase();

/** Head of Quality, a manager or an administrator: their assessments are final, as on the website. */
export function isQualityHead(staff: StaffForQuality): boolean {
  const role = lower(staff.role);
  const position = lower(staff.position);
  return (
    role === "quality manager" ||
    position.includes("quality manager") ||
    position.includes("head of quality") ||
    role === "super admin" ||
    role === "administrator" ||
    role === "admin" ||
    role === "manager"
  );
}

/**
 * Who may enter an assessment: what the website's form allows (Super Admin, Manager, or Quality Control access
 * with the edit right) and what the saving routine in the database accepts (administrator, or Quality Control
 * create or full access). Both must hold, so the phone never offers a save that would be refused.
 */
export function canEnterAssessments(staff: StaffForQuality): boolean {
  const role = (staff.role ?? "").trim();
  const permissions = staff.permissions ?? [];
  const admin = role === "Super Admin" || role === "Administrator";
  const everything = permissions.includes("*");
  const quality = everything || permissions.some((p) => p === "Quality Control" || p.startsWith("Quality Control:"));
  const formAllows =
    role === "Super Admin" ||
    role === "Manager" ||
    (quality && (admin || everything || permissions.includes("Quality Control:edit")));
  const databaseAllows =
    admin || permissions.includes("Quality Control:create") || permissions.includes("Quality Control");
  return formAllows && databaseAllows;
}

export interface AssessmentEntry {
  referencePrice: number;
  moisture: number;
  group1?: number | undefined;
  group2?: number | undefined;
  below12?: number | undefined;
  pods?: number | undefined;
  husks?: number | undefined;
  stones?: number | undefined;
  robustaInArabica?: number | undefined;
}

const READING_LABELS: [keyof AssessmentEntry, string][] = [
  ["moisture", "Moisture"],
  ["group1", "Group 1 defects"],
  ["group2", "Group 2 defects"],
  ["below12", "Below 12"],
  ["pods", "Pods"],
  ["husks", "Husks"],
  ["stones", "Stones"],
];

/** Why the entry cannot be worked out, or null. With a sampling order every reading from the sample is required. */
export function assessmentEntryProblem(entry: AssessmentEntry, samplingOrderNumber: string | null): string | null {
  if (!(entry.moisture > 0)) return "Enter the moisture reading.";
  for (const [key, label] of [...READING_LABELS, ["robustaInArabica", "Robusta in Arabica"] as [keyof AssessmentEntry, string]]) {
    const value = entry[key];
    if (value !== undefined && !(value >= 0 && value <= 100)) return `${label} must be between 0 and 100.`;
  }
  if (!(entry.referencePrice > 0)) return "Enter the reference price per kilogram.";
  if (samplingOrderNumber !== null) {
    const missing = READING_LABELS.filter(([key]) => entry[key] === undefined).map(([, label]) => label);
    if (missing.length)
      return `Sampling order ${samplingOrderNumber} is linked. Fill in all readings from the sample: ${missing.join(", ")}.`;
  }
  return null;
}

export interface AssessmentOutcome {
  rejected: boolean;
  // Why the coffee is rejected, in the website's words; null when it is accepted.
  reason: string | null;
  // UGX per kilogram; 0 when rejected.
  pricePerKg: number;
  outturn: number;
  foreignMatter: number;
  // The calculator figures saved with the assessment.
  saved: {
    fm: number;
    clean_d14: number;
    outturn: number;
    outturn_price: number;
    final_price: number;
    quality_note: string;
    reject_outturn_price: boolean;
    reject_final: boolean;
  };
}

/** The calculator's answer for these readings: the website's Robusta calculator for Robusta, its Arabica one otherwise. */
export function assessmentOutcome(coffeeType: string | null | undefined, entry: AssessmentEntry): AssessmentOutcome {
  const n = (value: number | undefined) => value ?? 0;
  const readings = {
    moisture: entry.moisture,
    gp1: n(entry.group1),
    gp2: n(entry.group2),
    less12: n(entry.below12),
    pods: n(entry.pods),
    husks: n(entry.husks),
    stones: n(entry.stones),
  };
  if (isRobustaCoffee(coffeeType)) {
    const results = robustaAssessmentResults({
      refPrice: entry.referencePrice,
      moisture: readings.moisture,
      g1Defects: readings.gp1,
      g2Defects: readings.gp2,
      less12: readings.less12,
      pods: readings.pods,
      husks: readings.husks,
      stones: readings.stones,
      discretion: 0,
    });
    const price = results.isRejected ? 0 : results.actualPricePerKg;
    return {
      rejected: results.isRejected,
      reason: coffeeRejectionReason(readings, false),
      pricePerKg: price,
      outturn: results.outturn,
      foreignMatter: results.totalFM,
      saved: {
        fm: results.totalFM,
        clean_d14: 0,
        outturn: results.outturn,
        outturn_price: 0,
        final_price: price,
        quality_note: results.isRejected
          ? "Rejected by Robusta quality limits"
          : `Deduction/kg: UGX ${results.deductionPerKg}`,
        reject_outturn_price: results.isRejected,
        reject_final: results.isRejected,
      },
    };
  }
  const robustaInArabica = n(entry.robustaInArabica);
  const results = arabicaAssessmentResults({ refPrice: entry.referencePrice, ...readings, robustaInArabica, discretion: 0 });
  const price = typeof results.finalPrice === "number" ? results.finalPrice : 0;
  const outturn = typeof results.outturn === "number" ? results.outturn : 0;
  return {
    rejected: results.rejectFinal,
    reason: coffeeRejectionReason({ ...readings, robustaInArabica }),
    pricePerKg: results.rejectFinal ? 0 : price,
    outturn,
    foreignMatter: results.fm,
    saved: {
      fm: results.fm,
      clean_d14: results.cleanD14,
      outturn,
      outturn_price: typeof results.outturnPrice === "number" ? results.outturnPrice : 0,
      final_price: results.rejectFinal ? 0 : price,
      quality_note: results.qualityNote,
      reject_outturn_price: results.rejectOutturnPrice,
      reject_final: results.rejectFinal,
    },
  };
}

export type AssessmentRoute = "rejected" | "finance" | "approval";

/** Where a saved assessment goes: rejected lots to review, a head's assessment straight to Finance, the rest for approval. */
export function assessmentRoute(rejected: boolean, head: boolean): AssessmentRoute {
  return rejected ? "rejected" : head ? "finance" : "approval";
}

/** The saved statuses for each route, as the website writes them: the assessment, then the delivery's two steps. */
export const ROUTE_STATUSES: Record<AssessmentRoute, { assessment: string; deliveryFirst: string; deliveryThen: string }> = {
  rejected: { assessment: "rejected", deliveryFirst: "rejected", deliveryThen: "QUALITY_REJECTED" },
  finance: { assessment: "approved", deliveryFirst: "AWAITING_PRICING", deliveryThen: "assessed" },
  approval: { assessment: "pending_quality_manager", deliveryFirst: "AWAITING_PRICING", deliveryThen: "assessed" },
};
