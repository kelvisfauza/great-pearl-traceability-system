// The phone's universal search: what the website's AI search answered, reduced to what the phone can show.
// The search itself (what a person may read, the AI, the records it finds) stays in the ai-search service.

export interface AssistantRecord {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  /** The website page the record lives on, without its query; the phone opens its own screen for it when it has one. */
  path: string | null;
}

const words = (value: string) => value.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** A website link as a plain in-app path ("/suppliers"), or null for anything that is not one. */
export function pagePath(url: unknown): string | null {
  const link = text(url);
  if (!link || !link.startsWith("/") || link.startsWith("//")) return null;
  return link.split(/[?#]/)[0] || "/";
}

/** Reads the service's answer; anything that is not an answer reads as null, never as "nothing found". */
export function readAssistantAnswer(reply: unknown): { answer: string; records: AssistantRecord[]; links: { label: string; path: string }[] } | null {
  if (!reply || typeof reply !== "object") return null;
  const data = reply as Record<string, unknown>;
  if (typeof data["answer"] !== "string" && !Array.isArray(data["records"])) return null;
  const records = (Array.isArray(data["records"]) ? data["records"] : []).flatMap((entry, index): AssistantRecord[] => {
    const row = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : null;
    const title = text(row?.["title"]);
    if (!row || !title) return [];
    const kind = text(row["type"]) ?? "record";
    return [{ id: `${kind}:${text(row["id"]) ?? index}:${index}`, kind: words(kind), title, detail: text(row["subtitle"]), path: pagePath(row["url"]) }];
  });
  const seen = new Set<string>();
  const links = (Array.isArray(data["navigations"]) ? data["navigations"] : []).flatMap((entry) => {
    const row = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : null;
    const label = text(row?.["label"]);
    const path = pagePath(row?.["url"]);
    if (!label || !path || seen.has(path)) return [];
    seen.add(path);
    return [{ label, path }];
  });
  return { answer: text(data["answer"]) ?? "", records: records.slice(0, 12), links: links.slice(0, 6) };
}
