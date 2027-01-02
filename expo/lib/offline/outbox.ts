// Entries made with no connection, kept on this phone until the system has them. Each carries one sending
// number, so an entry sent twice is saved once. Nothing here moves money.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { ApiError, createStoreDelivery, listDeliverySamplingOrders, recordSale, reserveStoreDeliveryBatch } from "@/lib/api.gen";

import { applyOutcome, failureOutcome, upsert, type DeliveryEntry, type OutboxItem, type SendOutcome } from "./rules";
import { isOffline } from "./saved";

const PREFIX = "gac_outbox:";
let owner: string | null = null;
let items: OutboxItem[] = [];
const listeners = new Set<() => void>();
const NONE: OutboxItem[] = [];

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
  if (owner !== who) return;
  items = kept;
  for (const listener of listeners) listener();
}

/** Nobody is signed in: the entries stay stored for their owner and are no longer shown or sent. */
export function closeOutbox(): void {
  owner = null;
  items = NONE;
  for (const listener of listeners) listener();
}

export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
    () => NONE,
  );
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
    return { kind: "later" };
  } catch (error) {
    if (isOffline(error)) return { kind: "later" };
    return failureOutcome(error instanceof ApiError ? error.status : 500, item.kind === "sale" ? "sales" : "deliveries");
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
      set(applyOutcome(items, item.id, outcome));
      if (outcome.kind === "sent") result.sent += 1;
      else result.refused += 1;
    }
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
