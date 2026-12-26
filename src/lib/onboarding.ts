// What a new staff member is asked at first sign-in (website and phone share this one description), the checks
// on their answers, and what an approval copies onto the staff record.
export type FieldKind = "text" | "date" | "phone" | "number" | "choice";
export interface OnboardingField {
  key: string;
  label: string;
  required: boolean;
  kind: FieldKind;
  options?: string[];
  hint?: string;
}
export interface OnboardingSection {
  title: string;
  note?: string;
  fields: OnboardingField[];
}

const field = (key: string, label: string, required: boolean, kind: FieldKind = "text", extra: Partial<OnboardingField> = {}): OnboardingField => ({ key, label, required, kind, ...extra });

export const ONBOARDING_SECTIONS: OnboardingSection[] = [
  {
    title: "Personal information",
    fields: [
      field("fullName", "Full name, as on your National ID", true),
      field("dateOfBirth", "Date of birth", true, "date", { hint: "Year-month-day, for example 1995-04-23" }),
      field("gender", "Gender", true, "choice", { options: ["Female", "Male"] }),
      field("maritalStatus", "Marital status", false, "choice", { options: ["Single", "Married", "Divorced", "Widowed"] }),
      field("nationalId", "National ID number (NIN)", true),
      field("district", "Home district", false),
      field("tribe", "Tribe", false),
    ],
  },
  {
    title: "Contacts",
    fields: [
      field("phone", "Your phone number", true, "phone", { hint: "10 digits, for example 0772000111" }),
      field("altPhone", "Another phone number", false, "phone"),
      field("address", "Where you live", true),
      field("nextOfKinName", "Next of kin: name", true),
      field("nextOfKinPhone", "Next of kin: phone number", true, "phone"),
      field("nextOfKinRelationship", "Next of kin: relationship", false),
    ],
  },
  {
    title: "Education",
    fields: [
      field("educationLevel", "Highest level of education", true, "choice", { options: ["Primary", "O-Level", "A-Level", "Certificate", "Diploma", "Degree", "Masters or higher", "None"] }),
      field("institution", "School or institution", false),
      field("course", "Course or subject", false),
      field("yearCompleted", "Year completed", false, "number"),
    ],
  },
  {
    title: "Bank details",
    note: "Leave all three empty if you have no bank account.",
    fields: [field("bankName", "Bank name", false), field("accountName", "Account name", false), field("accountNumber", "Account number", false, "number")],
  },
  {
    title: "Mobile money",
    note: "The number your payments can be sent to.",
    fields: [field("mobileMoneyNumber", "Mobile money number", true, "phone", { hint: "10 digits, MTN or Airtel" }), field("mobileMoneyName", "Name registered on that number", true)],
  },
];

const FIELDS = ONBOARDING_SECTIONS.flatMap((section) => section.fields);
const local = (value: string) => /^0\d{9}$/.test(value.replace(/[\s-]/g, ""));

/** Only the known answers, trimmed; anything else sent is dropped. */
export function cleanDetails(details: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key, kind } of FIELDS) {
    const raw = details[key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
    if (kind === "phone") value = value.replace(/[\s-]/g, "");
    if (value) out[key] = value;
  }
  return out;
}

/** The first thing wrong with the answers, or null when they can be sent for review. */
export function detailsProblem(details: Record<string, string>, today: string): string | null {
  for (const { key, label, required, kind, options } of FIELDS) {
    const value = details[key] ?? "";
    if (!value) {
      if (required) return `Fill in: ${label}.`;
      continue;
    }
    if (kind === "phone" && !local(value)) return `${label}: enter 10 digits starting with 0.`;
    if (kind === "choice" && options && !options.includes(value)) return `${label}: choose one of the answers.`;
    if (kind === "number" && !/^\d+$/.test(value)) return `${label}: use digits only.`;
    if (kind === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return `${label}: write it as year-month-day, for example 1995-04-23.`;
      if (value > today) return `${label} cannot be in the future.`;
    }
  }
  const birth = details["dateOfBirth"];
  if (birth && Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) < 16) return "Check your date of birth: staff must be at least 16.";
  const bank = [details["bankName"], details["accountName"], details["accountNumber"]].filter(Boolean).length;
  if (bank !== 0 && bank !== 3) return "Bank details: fill in the bank name, account name and account number, or leave all three empty.";
  return null;
}

/** What an approval writes onto the staff record. Education and mobile money stay with the reviewed details. */
export function employeeChanges(details: Record<string, string>): Record<string, string | boolean> {
  const map: [string, string][] = [
    ["national_id_name", "fullName"],
    ["date_of_birth", "dateOfBirth"],
    ["gender", "gender"],
    ["marital_status", "maritalStatus"],
    ["national_id_number", "nationalId"],
    ["district", "district"],
    ["tribe", "tribe"],
    ["phone", "phone"],
    ["alt_phone", "altPhone"],
    ["address", "address"],
    ["next_of_kin_name", "nextOfKinName"],
    ["next_of_kin_phone", "nextOfKinPhone"],
    ["next_of_kin_relationship", "nextOfKinRelationship"],
    ["bank_name", "bankName"],
    ["account_name", "accountName"],
    ["account_number", "accountNumber"],
  ];
  const out: Record<string, string | boolean> = { profile_completed: true };
  for (const [column, key] of map) {
    const value = details[key];
    if (value) out[column] = value;
  }
  if (details["nextOfKinName"] && details["nextOfKinPhone"]) out["emergency_contact"] = `${details["nextOfKinName"]} ${details["nextOfKinPhone"]}`;
  return out;
}

/** What the person sees next: the form, the wait, or their account. */
export type OnboardingState = "none" | "required" | "submitted" | "sent_back" | "approved";
export const blocksAccount = (state: OnboardingState) => state === "required" || state === "submitted" || state === "sent_back";
