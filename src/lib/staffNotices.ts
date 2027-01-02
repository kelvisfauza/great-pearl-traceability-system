// Standard notices an administrator sends to staff from Settings. A notice is plain words with blanks written in
// [square brackets], filled in before sending, and {name}, which the sender replaces with each person's name.
// Pure: no network or database.

export interface StaffNotice {
  id: string;
  label: string;
  message: string;
  /** True for a notice the administrators saved themselves. */
  saved?: boolean;
}

export const STANDARD_NOTICES: StaffNotice[] = [
  { id: "airtime", label: "Airtime sent", message: "Dear {name}, your [month] airtime allowance has been sent to your phone. - Great Agro Coffee" },
  { id: "lunch", label: "Lunch allowance sent", message: "Dear {name}, your lunch allowance for [period] has been sent. - Great Agro Coffee" },
  { id: "closed", label: "Office closed", message: "Dear {name}, our offices and stores will be closed on [date] for [reason]. Work resumes on [return date]. - Great Agro Coffee" },
  { id: "meeting", label: "Staff meeting", message: "Dear {name}, there is a staff meeting on [date] at [time] at [place]. Please attend on time. - Great Agro Coffee" },
  { id: "maintenance", label: "System maintenance", message: "Dear {name}, the system will be unavailable on [date] from [start time] to [end time] for maintenance. Please finish your entries before then. - Great Agro Coffee" },
  { id: "report", label: "Report reminder", message: "Dear {name}, please file your [report] by [deadline]. - Great Agro Coffee" },
];

export const NOTICE_MAX = 900;
export const SAVED_NOTICES_MAX = 30;
const BLANK = /\[([^\[\]]{1,40})\]/g;

/** The blanks in a notice, each once, in the order they appear. */
export function noticeBlanks(message: string): string[] {
  const found: string[] = [];
  for (const match of message.matchAll(BLANK)) {
    const name = (match[1] ?? "").trim();
    if (name && !found.includes(name)) found.push(name);
  }
  return found;
}

/** The notice with each answered blank filled in; unanswered blanks stay as written. */
export function fillNotice(message: string, answers: Record<string, string>): string {
  return message.replace(BLANK, (whole, name: string) => {
    const answer = (answers[name.trim()] ?? "").trim();
    return answer || whole;
  });
}

/** Why the notice cannot be sent as it stands, or null. */
export function noticeProblem(filled: string): string | null {
  const text = filled.trim();
  if (text.length < 10) return "Write the notice first.";
  const open = noticeBlanks(text);
  if (open.length) return `Fill in: ${open.join(", ")}.`;
  if (text.length > NOTICE_MAX) return `Keep the notice under ${NOTICE_MAX} characters.`;
  return null;
}

/** How many text parts one person's notice takes (160 characters each), allowing for the length of a name. */
export const noticeParts = (filled: string) => Math.max(1, Math.ceil(filled.replaceAll("{name}", "Firstname Lastname").length / 160));

/** The notices saved by administrators, read safely from the saved setting. */
export function readSavedNotices(stored: unknown): StaffNotice[] {
  const items = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>)["items"] : null;
  if (!Array.isArray(items)) return [];
  const out: StaffNotice[] = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    const label = typeof row["label"] === "string" ? row["label"].trim().slice(0, 60) : "";
    const message = typeof row["message"] === "string" ? row["message"].trim().slice(0, NOTICE_MAX) : "";
    if (label && message) out.push({ id: `saved:${label}`, label, message, saved: true });
  }
  return out.slice(0, SAVED_NOTICES_MAX);
}
