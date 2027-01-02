// Copies of what the phone last loaded, shown when there is no connection. Kept per signed-in person and
// removed when they sign out.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ApiError } from "@/lib/api.gen";
import { BackendUnavailableError, UpdateRequiredError } from "@/lib/lovable-api";

const PREFIX = "gac_saved:";
let owner: string | null = null;

/** The signed-in person the saved copies and kept entries belong to; null when nobody is signed in. */
export function setOfflineOwner(email: string | null): void {
  owner = email ? email.trim().toLowerCase() : null;
}
export const offlineOwner = () => owner;

/** True when nothing answered at all: no connection, not a refusal or a fault the system reported. */
export function isOffline(error: unknown): boolean {
  return !(error instanceof ApiError) && !(error instanceof BackendUnavailableError) && !(error instanceof UpdateRequiredError);
}

const keyOf = (name: string, shared: boolean) => (shared ? `${PREFIX}all:${name}` : owner ? `${PREFIX}${owner}:${name}` : null);

export async function readSaved<T>(name: string, shared = false): Promise<{ data: T; at: string } | null> {
  const key = keyOf(name, shared);
  if (!key) return null;
  try {
    const text = await AsyncStorage.getItem(key);
    if (!text) return null;
    const saved = JSON.parse(text) as { data: T; at: string };
    return typeof saved?.at === "string" ? saved : null;
  } catch {
    return null;
  }
}

export async function writeSaved<T>(name: string, data: T, shared = false): Promise<void> {
  const key = keyOf(name, shared);
  if (!key) return;
  await AsyncStorage.setItem(key, JSON.stringify({ data, at: new Date().toISOString() })).catch(() => undefined);
}

/**
 * Reads from the system and keeps a copy; with no connection, answers with the copy and when it was saved.
 * `savedAt` is null for a fresh answer. A refusal or a fault is thrown as it is, never covered by a copy.
 */
export async function loadSaved<T>(name: string, read: () => Promise<T>, shared = false): Promise<{ data: T; savedAt: string | null }> {
  try {
    const data = await read();
    void writeSaved(name, data, shared);
    return { data, savedAt: null };
  } catch (error) {
    if (!isOffline(error)) throw error;
    const saved = await readSaved<T>(name, shared);
    if (!saved) throw error;
    return { data: saved.data, savedAt: saved.at };
  }
}

/** Removes one person's saved copies from this phone. Entries waiting to be sent are kept for them. */
export async function forgetSaved(email: string | null): Promise<void> {
  const who = email?.trim().toLowerCase();
  if (!who) return;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((key) => key.startsWith(`${PREFIX}${who}:`));
    if (mine.length > 0) await AsyncStorage.multiRemove(mine);
  } catch {
    // Nothing to remove, or storage is unavailable.
  }
}
