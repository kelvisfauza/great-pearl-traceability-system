// Entries made with no connection, kept on this phone until the system has them. Each carries one sending
// number, so an entry sent twice is saved once. Nothing here moves money.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import {
  ApiError,
  addMillingCustomer,
  applyForLeave,
  createSamplingOrder,
  createStoreDelivery,
  listDeliverySamplingOrders,
  notifySamplingOrder,
  recordDispatch,
  recordMillingHulling,
  recordSale,
  reportKeptEntries,
  reserveStoreDeliveryBatch,
} from "@/lib/api.gen";
import { deviceDetails, getDeviceId } from "@/lib/device";

import { addSent, applyOutcome, failureOutcome, keptReport, keptSignature, KIND_WORK, upsert, type DeliveryEntry, type OutboxItem, type SendOutcome, type SentItem } from "./rules";
import { isOffline } from "./saved";

const PREFIX = "gac_outbox:";
const SENT_PREFIX = "gac_sent:";
let owner: string | null = null;
let items: OutboxItem[] = [];
let sent: SentItem[] = [];
const listeners = new Set<() => void>();
const NONE: OutboxItem[] = [];
const NONE_SENT: SentItem[] = [];
/** What this phone last told the system it holds; a phone holding nothing at first has nothing to tell. */
let reported = "";

function set(next: OutboxItem[]) {
  items = next;
  for (const listener of listeners) listener();
  if (owner) void AsyncStorage.setItem(PREFIX + owner, JSON.stringify(next)).catch(() => undefined);
}

/** Loads the entries this person left on this phone. */
export async function openOutbox(email: string): Promise<void> {
  const who = email.trim().toLowerCase();
  if (owner === who) return;
  owner = who;
  let kept: OutboxItem[] = [];
  try {
    const text = await AsyncStorage.getItem(PREFIX + who);
    const parsed: unknown = text ? JSON.parse(text) : [];
    if (Array.isArray(parsed)) kept = parsed as OutboxItem[];
  } catch {
    kept = [];
  }
  let log: SentItem[] = [];
  try {
    const text = await AsyncStorage.getItem(SENT_PREFIX + who);
    const parsed: unknown = text ? JSON.parse(text) : [];
    if (Array.isArray(parsed)) log = parsed as SentItem[];
  } catch {
    log = [];
  }
  if (owner !== who) return;
  items = kept;
  sent = log;
  reported = "";
  for (const listener of listeners) listener();
}

/** Nobody is signed in: the entries stay stored for their owner and are no longer shown or sent. */
export function closeOutbox(): void {
  owner = null;
  items = NONE;
  sent = NONE_SENT;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The entries made with no connection that the system now has, newest first. Kept on this phone only. */
export function useSent(): SentItem[] {
  return useSyncExternalStore(subscribe, () => sent, () => NONE_SENT);
}

function logSent(item: OutboxItem, message: string) {
  sent = addSent(sent, { id: item.id, kind: item.kind, title: item.title, detail: item.detail, createdAt: item.createdAt, sentAt: new Date().toISOString(), message });
  if (owner) void AsyncStorage.setItem(SENT_PREFIX + owner, JSON.stringify(sent)).catch(() => undefined);
}

/**
 * Tells the system what this phone still holds, once per change, so administrators can see who has unsent
 * entries. Quietly does nothing with no connection: the next change or send tries again.
 */
export async function reportKept(): Promise<void> {
  const mine = owner;
  const signature = keptSignature(items);
  if (!mine || signature === reported) return;
  try {
    const name = deviceDetails().deviceName;
    await reportKeptEntries({ deviceId: await getDeviceId(), ...(name ? { deviceName: name.slice(0, 120) } : {}), ...keptReport(items) });
    if (owner === mine) reported = signature;
  } catch {
    // No connection or not allowed: nothing is lost, the entries themselves stay on the phone.
  }
}

export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(subscribe, () => items, () => NONE);
}

export const findKept = (id: string) => items.find((item) => item.id === id) ?? null;
export const keptAssessment = (deliveryId: string) =>
  items.find((item) => item.kind === "assessment" && item.entry.deliveryId === deliveryId) ?? null;

/** Keeps an entry on this phone. False when nobody is signed in, so nothing was kept. */
export function keep(item: OutboxItem): boolean {
  if (!owner) return false;
  set(upsert(items, item));
  return true;
}

export function discard(id: string): void {
  if (items.some((item) => item.id === id)) set(items.filter((item) => item.id !== id));
}

function patchDelivery(id: string, entry: DeliveryEntry) {
  set(items.map((item) => (item.id === id && item.kind === "delivery" ? { ...item, entry } : item)));
}

async function sendDelivery(id: string, first: DeliveryEntry): Promise<SendOutcome> {
  let entry = first;
  if (entry.sampleTaken && !entry.samplingOrderId) {
    // Sampling orders cannot be read without a connection: one waiting order is attached, more is the person's choice.
    const { orders } = await listDeliverySamplingOrders({ supplierId: entry.supplier.id });
    const only = orders.length === 1 ? orders[0] : undefined;
    if (!only) {
      return {
        kind: "refused",
        message: orders.length === 0 ? "This supplier has no sampling order waiting to be attached. Open it and check the sample answer." : "Choose the sampling order for this delivery.",
      };
    }
    entry = { ...entry, samplingOrderId: only.id };
    patchDelivery(id, entry);
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!entry.batchNumber) {
      const reserved = await reserveStoreDeliveryBatch({ date: entry.date });
      entry = { ...entry, batchNumber: reserved.batchNumber };
      patchDelivery(id, entry);
    }
    const result = await createStoreDelivery({
      opId: id,
      supplierId: entry.supplier.id,
      coffeeType: entry.coffeeType,
      date: entry.date,
      kilograms: entry.kilograms,
      bags: entry.bags,
      batchNumber: entry.batchNumber ?? "",
      sampleTaken: entry.sampleTaken,
      ...(entry.samplingOrderId ? { samplingOrderId: entry.samplingOrderId } : {}),
    });
    if (result.ok) return { kind: "sent", message: result.message };
    if (!result.newBatchNeeded || attempt > 0) return { kind: "refused", message: result.message };
    const { batchNumber: _used, ...rest } = entry;
    entry = rest;
    patchDelivery(id, entry);
  }
  return { kind: "later" };
}

async function sendOne(item: OutboxItem): Promise<SendOutcome> {
  try {
    if (item.kind === "delivery") return await sendDelivery(item.id, item.entry);
    if (item.kind === "sale") {
      const { customerName: _name, ...sale } = item.entry;
      const answer = await recordSale({ ...sale, opId: item.id });
      return answer.ok ? { kind: "sent", message: answer.message } : { kind: "refused", message: answer.message };
    }
    const said = (answer: { ok: boolean; message: string }): SendOutcome => ({ kind: answer.ok ? "sent" : "refused", message: answer.message });
    if (item.kind === "hulling") {
      const { customerName: _name, ...hulling } = item.entry;
      return said(await recordMillingHulling({ ...hulling, opId: item.id }));
    }
    if (item.kind === "millingCustomer") return said(await addMillingCustomer({ ...item.entry, opId: item.id }));
    if (item.kind === "dispatch") return said(await recordDispatch({ ...item.entry, opId: item.id }));
    if (item.kind === "leave") return said(await applyForLeave(item.entry));
    if (item.kind === "samplingOrder") {
      const answer = await createSamplingOrder({ ...item.entry, opId: item.id });
      if (!answer.ok || !answer.order)
        return { kind: "refused", message: answer.similar.length > 0 ? `${answer.message} Open it to look at them.` : answer.message };
      // The lab is told as for an order saved with a connection; a failed notice never undoes the saved order.
      void notifySamplingOrder({ orderId: answer.order.id }).catch(() => undefined);
      return { kind: "sent", message: answer.message };
    }
    return { kind: "later" };
  } catch (error) {
    if (isOffline(error)) return { kind: "later" };
    return failureOutcome(error instanceof ApiError ? error.status : 500, KIND_WORK[item.kind]);
  }
}

let running: Promise<{ sent: number; refused: number; signedOut: boolean }> | null = null;

/** Sends every waiting entry, oldest first, one at a time. Stops at the first one that cannot reach the system. */
export function sendWaiting(): Promise<{ sent: number; refused: number; signedOut: boolean }> {
  running ??= (async () => {
    const result = { sent: 0, refused: 0, signedOut: false };
    const mine = owner;
    for (const item of items.filter((kept) => kept.state === "waiting")) {
      const outcome = await sendOne(item);
      // Signed out or changed person meanwhile: what came back belongs to nobody on screen.
      if (owner !== mine) break;
      if (outcome.kind === "signedOut") {
        result.signedOut = true;
        break;
      }
      if (outcome.kind === "later") break;
      if (outcome.kind === "sent") logSent(item, outcome.message);
      set(applyOutcome(items, item.id, outcome));
      if (outcome.kind === "sent") result.sent += 1;
      else result.refused += 1;
    }
    void reportKept();
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
