// The price calculations behind a Quality assessment, one for Arabica and one for Robusta. The website's
// calculators and the phone's assessment form both run these, so a delivery gets the same price everywhere.
// The formulas were moved here unchanged from the two calculator screens.
import { coffeeRejectionReason } from "./coffeeRejectionRules";

export interface ArabicaReadings {
  refPrice: number;
  moisture: number;
  robustaInArabica: number;
  gp1: number;
  gp2: number;
  less12: number;
  pods: number;
  husks: number;
  stones: number;
  discretion: number;
}

export interface ArabicaResults {
  fm: number;
  actualOtt: number;
  cleanD14: number;
  outturn: number | string;
  outturnPrice: number | string | null;
  finalPrice: number | string | null;
  qualityNote: string;
  rejectOutturnPrice: boolean;
  rejectFinal: boolean;
}

const over = (x: number, lim: number) => Math.max(0, x - lim);

export function arabicaAssessmentResults(readings: ArabicaReadings): ArabicaResults {
  const { refPrice, moisture, robustaInArabica, gp1, gp2, less12, pods, husks, stones, discretion } = readings;

  // Derived calculations - Robusta in Arabica affects actual outturn
  const fm = pods + husks + stones;
  const actualOtt = 100 - (gp1 + gp2 + pods + husks + stones + less12 + robustaInArabica);

  // CLEAN (D14) - Robusta in Arabica affects this
  const cleanD14 = 100
    - over(moisture, 14)
    - over(gp1, 4)
    - over(gp2, 10)
    - over(less12, 1)
    - robustaInArabica; // Robusta contamination reduces D14

  // OUTTURN - Rejection if Robusta > 3% or GP1 > 14%
  let outturn: number | string;
  if (coffeeRejectionReason({ moisture, gp1, gp2, less12, pods, husks, stones, robustaInArabica })) {
    outturn = 'REJECT';
  } else {
    outturn = 100
      - over(moisture, 14)
      - over(gp1, 4)
      - over(gp2, 10)
      - (pods > 0 ? pods : 0)
      - (husks > 0 ? husks : 0)
      - (stones > 0 ? stones : 0)
      - over(less12, 1)
      - robustaInArabica; // Robusta contamination reduces outturn
  }

  // Common penalty components
  const moistPenalty = (moisture >= 14) ? over(moisture, 14) * refPrice * 0.02 : 0;
  const gp1Penalty = over(gp1, 4) * 50;
  const gp2Penalty = over(gp2, 10) * 20;
  const d14LowPenalty = (cleanD14 < 78) ? (78 - cleanD14) * 50 : 0;
  const d14HighBonus = (cleanD14 > 82) ? (cleanD14 - 82) * 50 : 0;

  // OUTTURN PRICE - Added Robusta > 3% and GP1 > 14% rejection
  let outturnPrice: number | string | null = null;
  const rejectOutturnPrice = coffeeRejectionReason({ moisture, gp1, gp2, less12, pods, husks, stones, robustaInArabica }) !== null;

  if (refPrice <= 0 || isNaN(refPrice)) {
    outturnPrice = null;
  } else if (rejectOutturnPrice) {
    outturnPrice = 'REJECT';
  } else {
    const premiumCondition = (gp1 <= 1 && gp2 <= 5 && moisture <= 13 && cleanD14 >= 80 && less12 <= 1 && robustaInArabica === 0);
    const premiumBlock = Math.min((premiumCondition ? 2000 : 0) + d14HighBonus, 2000);
    const less12Penalty_OP = over(less12, 1) * 30;
    const robustaPenalty = robustaInArabica * 100; // Penalty for Robusta contamination
    outturnPrice = refPrice + premiumBlock - moistPenalty - gp1Penalty - gp2Penalty - d14LowPenalty + d14HighBonus - less12Penalty_OP - robustaPenalty + discretion;
  }

  // FINAL PRICE - Added Robusta > 3% and GP1 > 14% rejection
  let finalPrice: number | string | null = null;
  const rejectFinal = coffeeRejectionReason({ moisture, gp1, gp2, less12, pods, husks, stones, robustaInArabica }) !== null;

  if (refPrice <= 0 || isNaN(refPrice)) {
    finalPrice = null;
  } else if (rejectFinal) {
    finalPrice = 'REJECT';
  } else {
    const premiumConditionF = (gp1 <= 1 && gp2 <= 5 && moisture <= 13 && cleanD14 >= 80 && less12 <= 1 && pods === 0 && husks === 0 && stones === 0 && robustaInArabica === 0);
    const premiumBlockF = Math.min((premiumConditionF ? 2000 : 0) + d14HighBonus, 2000);
    const fmPenalty = pods * 100 + husks * 150 + stones * 150;
    const less12Penalty_FP = over(less12, 1) * 40;
    const robustaPenalty = robustaInArabica * 100; // Penalty for Robusta contamination
    finalPrice = refPrice + premiumBlockF - moistPenalty - gp1Penalty - gp2Penalty - d14LowPenalty + d14HighBonus - fmPenalty - less12Penalty_FP - robustaPenalty + discretion;
  }

  // Quality Note - Added Robusta and GP1 rejection messages
  let qualityNote = '';
  const rejectionReason = coffeeRejectionReason({ moisture, gp1, gp2, less12, pods, husks, stones, robustaInArabica });
  if (rejectionReason) qualityNote = `Rejected: ${rejectionReason}`;
  else {
    qualityNote = ((gp1 <= 1 && gp2 <= 5 && moisture <= 13 && cleanD14 >= 80 && less12 <= 1 && pods === 0 && husks === 0 && stones === 0 && robustaInArabica === 0)
      ? 'Bonus: Premium Price Applied'
      : 'Standard/Penalty Price Applied');
  }

  return { fm, actualOtt, cleanD14, outturn, outturnPrice, finalPrice, qualityNote, rejectOutturnPrice, rejectFinal };
}

export interface RobustaReadings {
  refPrice: number;
  moisture: number;
  g1Defects: number;
  g2Defects: number;
  less12: number;
  pods: number;
  husks: number;
  stones: number;
  discretion: number;
}

export interface RobustaResults {
  totalDefects: number;
  outturn: number;
  totalFM: number;
  isRejected: boolean;
  moistureDeductionPercent: number;
  totalDeductionPercent: number;
  deductionPerKg: number;
  actualPricePerKg: number;
}

export const ROBUSTA_TARGET_MOISTURE = 14;

export function robustaAssessmentResults(readings: RobustaReadings): RobustaResults {
  const { refPrice, moisture, g1Defects, g2Defects, less12, pods, husks, stones, discretion } = readings;

  // Calculate total FM (pods + husks + stones)
  const totalFM = pods + husks + stones;
  const isRejected = coffeeRejectionReason({ moisture, gp1: g1Defects, gp2: g2Defects, less12, pods, husks, stones }, false) !== null;

  // Calculate total defects and outturn (G1, G2, Less12, and FM affect outturn)
  const totalDefects = g1Defects + g2Defects + less12 + totalFM;
  const outturn = 100 - totalDefects;

  // Deduct only moisture above the agreed Robusta target.
  const moistureDiff = moisture - ROBUSTA_TARGET_MOISTURE;
  const moistureDeductionPercent = moistureDiff > 0 ? moistureDiff : 0;

  // Excess G1/G2 defects and moisture combine with Less12 and foreign matter.
  // Less 12 has equal deductions as pods (affects both outturn AND price)
  const totalDeductionPercent = less12 + totalFM + moistureDeductionPercent
    + Math.max(0, g1Defects - 3) + Math.max(0, g2Defects - 8);

  // Deduction per kg = refPrice × totalDeductionPercent / 100
  const deductionPerKg = (refPrice * totalDeductionPercent) / 100 + discretion;

  // Actual price per kg = refPrice - deduction per kg
  const actualPricePerKg = refPrice - deductionPerKg;

  return {
    totalDefects,
    outturn,
    totalFM,
    isRejected,
    moistureDeductionPercent,
    totalDeductionPercent,
    deductionPerKg,
    actualPricePerKg: Math.max(0, actualPricePerKg),
  };
}
