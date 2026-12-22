import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { approvalAsksFingerprint } from "@/lib/quick-signin-rules";

/**
 * Fingerprint or face sign-in. The email and password a person just signed in with are kept in the phone's
 * own secure store, locked so that only their fingerprint or face on this phone opens it; they never leave
 * the phone. Reading them back is the sign-in, and the same lock confirms an approval.
 */
const SECRET_KEY = "gac_quick_signin";
const OWNER_KEY = "gac_quick_signin_owner";
const SKIPPED_KEY = "gac_quick_signin_skipped";
const LOCKED: SecureStore.SecureStoreOptions = { requireAuthentication: true, keychainService: "gac-quick-signin" };

/** Whether this phone has a fingerprint or face set up that can lock the store. Never in Quick view. */
export function phoneCanConfirm(): boolean {
  if (Platform.OS === "web") return false;
  try {
    return SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

/** The email it is turned on for on this phone, or null. */
export async function quickSignInOwner(): Promise<string | null> {
  return AsyncStorage.getItem(OWNER_KEY).catch(() => null);
}

export async function quickSignInSkippedBy(): Promise<string | null> {
  return AsyncStorage.getItem(SKIPPED_KEY).catch(() => null);
}

export async function skipQuickSignIn(email: string | null): Promise<void> {
  if (email) await AsyncStorage.setItem(SKIPPED_KEY, email.toLowerCase()).catch(() => undefined);
  else await AsyncStorage.removeItem(SKIPPED_KEY).catch(() => undefined);
}

/** Turns it on; the phone asks for the fingerprint or face. False when the person backed out or it could not be saved. */
export async function turnOnQuickSignIn(email: string, password: string): Promise<boolean> {
  if (!phoneCanConfirm()) return false;
  try {
    await SecureStore.setItemAsync(SECRET_KEY, JSON.stringify({ email, password }), { ...LOCKED, authenticationPrompt: "Confirm to turn on quick sign-in" });
    await AsyncStorage.setItem(OWNER_KEY, email.toLowerCase());
    await AsyncStorage.removeItem(SKIPPED_KEY).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export async function turnOffQuickSignIn(): Promise<void> {
  await AsyncStorage.removeItem(OWNER_KEY).catch(() => undefined);
  if (Platform.OS === "web") return;
  await SecureStore.deleteItemAsync(SECRET_KEY, LOCKED).catch(() => undefined);
}

export type QuickSignIn = { kind: "ok"; email: string; password: string } | { kind: "cancelled" } | { kind: "gone" };

/** Asks for the fingerprint or face and hands back what was saved. "gone" when the phone's fingerprints changed or it was never on. */
export async function readQuickSignIn(prompt: string): Promise<QuickSignIn> {
  if (!phoneCanConfirm()) return { kind: "gone" };
  let saved: string | null;
  try {
    saved = await SecureStore.getItemAsync(SECRET_KEY, { ...LOCKED, authenticationPrompt: prompt });
  } catch {
    return { kind: "cancelled" };
  }
  if (!saved) return { kind: "gone" };
  try {
    const found = JSON.parse(saved) as { email?: unknown; password?: unknown };
    if (typeof found.email === "string" && typeof found.password === "string") return { kind: "ok", email: found.email, password: found.password };
  } catch {
    // Unreadable: treated as never turned on.
  }
  return { kind: "gone" };
}

/**
 * Before an approval is sent: asks for the fingerprint or face of the person it is turned on for.
 * "off" where it is not turned on for them, so the approval goes ahead as before.
 */
export async function confirmOnPhone(email: string, prompt: string): Promise<"confirmed" | "cancelled" | "off"> {
  const can = phoneCanConfirm();
  if (!approvalAsksFingerprint(await quickSignInOwner(), email, can)) return "off";
  const read = await readQuickSignIn(prompt);
  if (read.kind === "ok") return "confirmed";
  if (read.kind === "gone") {
    await turnOffQuickSignIn();
    return "off";
  }
  return "cancelled";
}
