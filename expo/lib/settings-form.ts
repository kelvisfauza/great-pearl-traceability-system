// What the person has typed on a System Settings control, and what to send when they save. Pure, so it is tested.
// The server checks every answer again; these words only save a round trip.

export interface FormField {
  key: string;
  kind: string;
  label: string;
  unit: string | null;
  min: number | null;
  max: number | null;
  whole: boolean;
  maxLength: number | null;
  maxItems: number | null;
}
export interface FormValue {
  key: string;
  on: boolean | null;
  number: number | null;
  text: string | null;
  items: string[] | null;
}
/** One answer as it sits in the form: a number is kept as the words typed. */
export interface Answer {
  on?: boolean;
  text?: string;
  items?: string[];
}
export type Draft = Record<string, Answer>;
export interface Change {
  label: string;
  from: string;
  to: string;
}
export interface Sent {
  key: string;
  on?: boolean;
  number?: number;
  text?: string;
  items?: string[];
}

const KNOWN = ["switch", "number", "text", "time", "lines", "notes"];
export const knownKind = (kind: string) => KNOWN.includes(kind);

export function draftFrom(values: readonly FormValue[]): Draft {
  const draft: Draft = {};
  for (const value of values) {
    if (value.on !== null) draft[value.key] = { on: value.on };
    else if (value.number !== null) draft[value.key] = { text: String(value.number) };
    else if (value.items !== null) draft[value.key] = { items: [...value.items] };
    else draft[value.key] = { text: value.text ?? "" };
  }
  return draft;
}

const grouped = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const words = (field: FormField, answer: Answer | undefined): string => {
  if (field.kind === "switch") return answer?.on ? "On" : "Off";
  if (field.kind === "number") {
    const n = Number((answer?.text ?? "").replace(/,/g, ""));
    return `${Number.isFinite(n) ? grouped(n) : (answer?.text ?? "")}${field.unit ? ` ${field.unit}` : ""}`;
  }
  if (field.kind === "lines" || field.kind === "notes") {
    const count = answer?.items?.length ?? 0;
    return count === 0 ? "None" : `${count} ${field.kind === "notes" ? (count === 1 ? "slide" : "slides") : count === 1 ? "line" : "lines"}`;
  }
  return answer?.text?.trim() || "Empty";
};

/** What is wrong with one typed answer, or null. */
export function answerProblem(field: FormField, answer: Answer | undefined): string | null {
  if (field.kind === "number") {
    const typed = (answer?.text ?? "").replace(/,/g, "").trim();
    const n = Number(typed);
    if (!typed || !Number.isFinite(n)) return "Enter a number.";
    if (field.whole && !Number.isInteger(n)) return "Whole numbers only.";
    if ((field.min !== null && n < field.min) || (field.max !== null && n > field.max)) return field.min !== null && field.max !== null ? `Enter ${grouped(field.min)} to ${grouped(field.max)}.` : field.min !== null ? `Enter ${grouped(field.min)} or more.` : `Enter ${grouped(field.max ?? 0)} or less.`;
    return null;
  }
  if (field.kind === "time") return /^([01]\d|2[0-3]):[0-5]\d$/.test((answer?.text ?? "").trim()) ? null : "Enter a time like 23:00.";
  if (field.kind === "text") return (answer?.text ?? "").trim() ? null : "This cannot be empty.";
  if (field.kind === "lines" || field.kind === "notes") {
    const items = answer?.items ?? [];
    if (field.maxItems !== null && items.length > field.maxItems) return `Keep it to ${field.maxItems}.`;
    if (items.some((item) => !(item.split("\n")[0] ?? "").trim())) return field.kind === "notes" ? "Every slide needs a heading." : "Remove the empty line.";
  }
  return null;
}

const sameItems = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

/** The answers that differ from what is saved, ready to send, with the words for the review step. */
export function formChanges(fields: readonly FormField[], saved: Draft, draft: Draft): { send: Sent[]; changes: Change[]; problem: string | null } {
  const send: Sent[] = [];
  const changes: Change[] = [];
  let problem: string | null = null;
  for (const field of fields) {
    if (!knownKind(field.kind)) continue;
    const was = saved[field.key];
    const now = draft[field.key];
    if (!was || !now) continue;
    const wrong = answerProblem(field, now);
    let changed = false;
    if (field.kind === "switch") {
      changed = was.on !== now.on;
      if (changed) send.push({ key: field.key, on: now.on === true });
    } else if (field.kind === "number") {
      const n = Number((now.text ?? "").replace(/,/g, ""));
      changed = wrong !== null ? (now.text ?? "") !== (was.text ?? "") : n !== Number(was.text);
      if (changed && !wrong) send.push({ key: field.key, number: n });
    } else if (field.kind === "lines" || field.kind === "notes") {
      changed = !sameItems(was.items ?? [], now.items ?? []);
      if (changed) send.push({ key: field.key, items: now.items ?? [] });
    } else {
      changed = (was.text ?? "").trim() !== (now.text ?? "").trim();
      if (changed) send.push({ key: field.key, text: (now.text ?? "").trim() });
    }
    if (!changed) continue;
    if (wrong && !problem) problem = `${field.label}: ${wrong}`;
    changes.push({ label: field.label, from: words(field, was), to: words(field, now) });
  }
  return { send, changes, problem };
}

/** A slide kept as one answer: its heading on the first line, its message after. */
export const slideParts = (item: string) => {
  const at = item.indexOf("\n");
  return at < 0 ? { title: item, body: "" } : { title: item.slice(0, at), body: item.slice(at + 1) };
};
export const slideItem = (title: string, body: string) => `${title.replace(/\n/g, " ")}\n${body}`;
