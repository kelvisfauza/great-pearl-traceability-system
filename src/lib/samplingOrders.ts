// Rules for sampling orders on the phone, shared with their server operations. They follow the website's
// Sampling Orders tab: the same sample types, the same required answers and the same status words.

export const SAMPLE_TYPES = [
  { value: "delivery", label: "Delivery" },
  { value: "offer_sample", label: "Offer sample" },
  { value: "presample", label: "Presample" },
  { value: "dispatch", label: "Dispatch" },
] as const;

export type SampleType = (typeof SAMPLE_TYPES)[number]["value"];

/** A saved sample type in words; a type this list does not know is shown as saved. */
export function sampleTypeLabel(type: string | null | undefined): string {
  const saved = (type ?? "").trim();
  return (
    SAMPLE_TYPES.find((entry) => entry.value === saved)?.label ??
    saved.replace(/_/g, " ")
  );
}

/** Where a sample stands: assessed, received in the lab, or still pending. */
export function samplingStatusLabel(status: string | null | undefined): string {
  const saved = (status ?? "").trim().toLowerCase();
  if (saved === "assessed") return "Assessed";
  if (saved === "received") return "Received in lab";
  return "Pending";
}

/** Still to be worked on by the lab. */
export function samplingWaiting(status: string | null | undefined): boolean {
  const saved = (status ?? "").trim().toLowerCase();
  return saved === "pending" || saved === "received";
}

export interface NewSamplingOrder {
  supplierName: string;
  sampleType: string;
  sampledBy: string;
  moisture?: number | undefined;
}

/**
 * Why a new sampling order cannot be saved, or null when it can. Only an offer sample may name someone who is
 * not in the supplier list, so every other sample matches its delivery.
 */
export function samplingOrderProblem(
  order: NewSamplingOrder,
  supplierIsSaved: boolean,
): string | null {
  if (
    !order.supplierName.trim() ||
    !order.sampleType ||
    !order.sampledBy.trim()
  ) {
    return "Supplier, sample type and sampled by are required.";
  }
  if (!SAMPLE_TYPES.some((entry) => entry.value === order.sampleType))
    return "Choose the sample type.";
  if (order.sampleType !== "offer_sample" && !supplierIsSaved) {
    return "Pick the supplier from the supplier list. Only offer samples can use a typed name.";
  }
  if (
    order.moisture !== undefined &&
    !(order.moisture >= 0 && order.moisture <= 100)
  ) {
    return "Moisture must be between 0 and 100%.";
  }
  return null;
}

/**
 * Why a sample cannot be received in the lab, or null: the website confirms a sample by its grams and its
 * moisture reading, and both are required.
 */
export function sampleReceiptProblem(grams: number | undefined, moisture: number | undefined): string | null {
  if (grams === undefined || !(grams > 0)) return "Type the grams received to confirm the sample.";
  if (moisture === undefined || Number.isNaN(moisture)) return "Type the moisture reading to confirm the sample.";
  if (moisture < 0 || moisture > 100) return "Moisture must be between 0 and 100%.";
  return null;
}
