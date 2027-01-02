// What the phone keeps when there is no connection, and what happens to each kept entry when it is sent.
// Pure rules: nothing here reads storage or the network.

export interface DeliveryEntry {
  supplier: { id: string; name: string; phone: string | null };
  coffeeType: "arabica" | "robusta";
  date: string;
  kilograms: number;
  bags: number;
  sampleTaken: boolean;
  samplingOrderId?: string;
  /** Set once the system has given this delivery a batch number. */
  batchNumber?: string;
}

export interface SaleEntry {
  date: string;
  customerId: string;
  customerName: string;
  coffeeType: string;
  kg: number;
  unitPrice: number;
  total: number;
  truck: string;
  driver: string;
  moisture?: number;
}

/** Readings as they were typed. The price is worked out and confirmed by a person once the connection is back. */
export interface AssessmentEntry {
  deliveryId: string;
  price: string;
  readings: Record<string, string>;
  orderId: string | null;
  assessedBy: string;
  formNumber: string;
  comments: string;
}

export interface HullingEntry {
  customerId: string;
  customerName: string;
  kilograms: number;
  ratePerKg: number;
  amountPaid: number;
  seenTotal: number;
  notes?: string;
  /** The day the coffee was hulled, so a record sent days later keeps its own day. */
  date: string;
}

export interface MillingCustomerEntry {
  name: string;
  phone?: string;
  address?: string;
  openingBalance: number;
}

export interface SamplingOrderEntry {
  supplierName: string;
  sampleType: "delivery" | "offer_sample" | "presample" | "dispatch";
  sampledBy: string;
  moisture?: number;
  notes?: string;
  allowSimilar?: boolean;
  /** When the sample was taken. */
  takenAt: string;
}

export interface DispatchEntry {
  date: string;
  vehicle: string;
  driver: string;
  traceable: boolean;
  driverPhone?: string;
  buyer?: string;
  coffeeType?: string;
  warehouse?: string;
  seals?: string;
  batches?: string;
  remarks?: string;
  bags?: number;
  netKg?: number;
}

export interface LeaveEntry {
  type: string;
  start: string;
  end: string;
  reason?: string;
}

/** waiting: sent by itself. attention: the system refused it, a person must open it. finish: a person must confirm it. */
export type OutboxState = "waiting" | "attention" | "finish";

interface Kept {
  /** Also the sending number: the system saves an entry with the same number once. */
  id: string;
  state: OutboxState;
  title: string;
  detail: string;
  createdAt: string;
  message: string | null;
}

export type OutboxItem =
  | (Kept & { kind: "delivery"; entry: DeliveryEntry })
  | (Kept & { kind: "sale"; entry: SaleEntry })
  | (Kept & { kind: "assessment"; entry: AssessmentEntry })
  | (Kept & { kind: "hulling"; entry: HullingEntry })
  | (Kept & { kind: "millingCustomer"; entry: MillingCustomerEntry })
  | (Kept & { kind: "samplingOrder"; entry: SamplingOrderEntry })
  | (Kept & { kind: "dispatch"; entry: DispatchEntry })
  | (Kept & { kind: "leave"; entry: LeaveEntry });

export const KIND_WORDS: Record<OutboxItem["kind"], string> = {
  delivery: "Delivery",
  sale: "Sale",
  assessment: "Quality readings",
  hulling: "Hulling record",
  millingCustomer: "Milling customer",
  samplingOrder: "Sampling order",
  dispatch: "Dispatch",
  leave: "Leave request",
};

/** What a refused send is called in "Your account cannot record …". */
export const KIND_WORK: Record<OutboxItem["kind"], string> = {
  delivery: "deliveries",
  sale: "sales",
  assessment: "quality readings",
  hulling: "hulling",
  millingCustomer: "milling customers",
  samplingOrder: "sampling orders",
  dispatch: "a dispatch",
  leave: "leave requests",
};

/** An entry made with no connection that the system now has. */
export interface SentItem {
  id: string;
  kind: OutboxItem["kind"];
  title: string;
  detail: string;
  createdAt: string;
  sentAt: string;
  /** What the system answered when it saved it. */
  message: string;
}

/** The sent entries with one more, newest first, without repeats and no longer than the cap. */
export function addSent(list: SentItem[], item: SentItem, cap = 100): SentItem[] {
  return [item, ...list.filter((sent) => sent.id !== item.id)].slice(0, cap);
}

/** What this phone tells the system it still holds: the counts, and its 30 oldest entries. */
export function keptReport(items: OutboxItem[]) {
  const { waiting, open } = outboxCounts(items);
  const entries = [...items]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 30)
    .map((item) => ({
      kind: KIND_WORDS[item.kind],
      title: item.title.slice(0, 200),
      state: item.state === "waiting" ? ("waiting" as const) : ("needsPerson" as const),
      enteredAt: item.createdAt,
    }));
  return { waiting, needsPerson: open, entries };
}

/** Changes whenever what the phone holds changes, so it is reported once per change. */
export function keptSignature(items: OutboxItem[]): string {
  return items.map((item) => `${item.id}:${item.state}`).sort().join("|");
}

export type SendOutcome =
  | { kind: "sent"; message: string }
  | { kind: "refused"; message: string }
  /** No connection, or the system could not answer: keep it and try again. */
  | { kind: "later" }
  | { kind: "signedOut" };

/** What a failed send means, from the answer's status; null when nothing answered at all. */
export function failureOutcome(status: number | null, what: string): SendOutcome {
  if (status === 401) return { kind: "signedOut" };
  if (status === 403) return { kind: "refused", message: `Your account cannot record ${what}.` };
  if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return { kind: "refused", message: "The system did not accept this as entered. Open it and check the details." };
  }
  return { kind: "later" };
}

/** The kept entries after one of them was sent or refused. */
export function applyOutcome(items: OutboxItem[], id: string, outcome: SendOutcome): OutboxItem[] {
  if (outcome.kind === "sent") return items.filter((item) => item.id !== id);
  if (outcome.kind === "refused") {
    return items.map((item) => (item.id === id ? { ...item, state: "attention" as const, message: outcome.message } : item));
  }
  return items;
}

/** Adds an entry, or replaces the one with the same sending number. */
export function upsert(items: OutboxItem[], item: OutboxItem): OutboxItem[] {
  return items.some((kept) => kept.id === item.id) ? items.map((kept) => (kept.id === item.id ? item : kept)) : [...items, item];
}

export function outboxCounts(items: OutboxItem[]) {
  const waiting = items.filter((item) => item.state === "waiting").length;
  const open = items.length - waiting;
  return { waiting, open, total: items.length };
}

/** "2 entries waiting to be sent, 1 needs you". Empty when nothing is kept. */
export function outboxLine(items: OutboxItem[]): string {
  const { waiting, open } = outboxCounts(items);
  const parts: string[] = [];
  if (waiting > 0) parts.push(`${waiting} ${waiting === 1 ? "entry" : "entries"} waiting to be sent`);
  if (open > 0) parts.push(`${open} ${open === 1 ? "needs" : "need"} you`);
  return parts.join(", ");
}

export const STATE_WORDS: Record<OutboxState, string> = {
  waiting: "Waiting for a connection",
  attention: "Not accepted. Open it to correct it",
  finish: "Open it to work out the price and save",
};

/** How often the phone tries to send while entries wait and the app is open. */
export const SEND_EVERY_SECONDS = 60;

/** How long a phone may open the app without reaching the system, after its last checked sign-in. */
export const OFFLINE_OPEN_HOURS = 72;

export interface SavedSession {
  userId: string;
  at: string;
}

/** Whether a phone with no connection may open on its last checked sign-in. */
export function offlineOpenAllowed(saved: SavedSession | null, userId: string | null, now: number): boolean {
  if (!saved) return false;
  // With no connection the sign-in may not be readable at all; then the saved one stands for it.
  if (userId !== null && saved.userId !== userId) return false;
  const age = now - new Date(saved.at).getTime();
  return Number.isFinite(age) && age >= 0 && age <= OFFLINE_OPEN_HOURS * 60 * 60 * 1000;
}

interface Named {
  id: string;
  name: string;
}

/** The suppliers this phone has seen, newest answer first, without repeats. */
export function mergeNamed<T extends Named>(saved: T[], fresh: T[], cap = 600): T[] {
  const seen = new Set(fresh.map((row) => row.id));
  return [...fresh, ...saved.filter((row) => !seen.has(row.id))].slice(0, cap);
}

/** Saved suppliers whose name holds what was typed. */
export function filterNamed<T extends Named>(list: T[], text: string, limit = 30): T[] {
  const typed = text.trim().toLowerCase();
  return (typed ? list.filter((row) => row.name.toLowerCase().includes(typed)) : list).slice(0, limit);
}
