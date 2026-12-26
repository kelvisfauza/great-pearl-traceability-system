// Company announcements from the phone: the website's Announcement form (AnnouncementDialog), same departments,
// same saved rows. Change that form and this file together.
export const ANNOUNCEMENT_DEPARTMENTS = ["Operations", "Quality Control", "Production", "Administration", "Finance", "Sales & Marketing", "HR", "Store", "Reports", "IT", "Data Analysis", "Milling"] as const;
export const ANNOUNCEMENT_PRIORITIES = ["high", "medium", "low"] as const;

/** Why an announcement cannot be sent as typed, or null. */
export function announcementProblem(entry: { title: string; message: string; everyone: boolean; departments: readonly string[] }): string | null {
  if (!entry.title.trim()) return "Give the announcement a title.";
  if (!entry.message.trim()) return "Write the announcement.";
  if (!entry.everyone && entry.departments.length === 0) return "Choose who receives it: everyone, or at least one department.";
  if (entry.departments.some((name) => !(ANNOUNCEMENT_DEPARTMENTS as readonly string[]).includes(name))) return "Choose departments from the list.";
  return null;
}

export function announcementOutcome(people: number, everyone: boolean, texts: "sent" | "failed" | "none"): string {
  const who = everyone ? "all active staff" : `${people} ${people === 1 ? "person" : "people"}`;
  const lead = people > 0 ? `Announcement sent to ${who}.` : "Announcement saved, but nobody is in the chosen departments.";
  return texts === "sent" ? `${lead} Texts are going out too.` : texts === "failed" ? `${lead} The texts could not be sent.` : lead;
}
