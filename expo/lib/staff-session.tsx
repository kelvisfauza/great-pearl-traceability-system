import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import { supabase } from "@/integrations/supabase/client";
import {
  ApiError,
  checkStaffSession,
  resolveSignInEmail,
  sendSignInCode,
  verifySignInCode,
  type CheckStaffSessionOutput,
} from "@/lib/api.gen";
import { deviceDetails, getDeviceId } from "@/lib/device";
import { BackendUnavailableError, UpdateRequiredError } from "@/lib/lovable-api";
import { offlineOpenAllowed, type SavedSession } from "@/lib/offline/rules";
import { forgetSaved, isOffline, setOfflineOwner } from "@/lib/offline/saved";
import { forgetThisPhone } from "@/lib/push";
import { phoneCanConfirm, quickSignInOwner, quickSignInSkippedBy, readQuickSignIn, skipQuickSignIn, turnOffQuickSignIn, turnOnQuickSignIn } from "@/lib/quick-signin";
import { offerQuickSignIn, quickSignInReady } from "@/lib/quick-signin-rules";
import { signIn as passwordSignIn, signOut as endSession } from "@/lib/supabase-auth";

// Remembers that this account already passed the code on this phone, so reopening the app does not ask again.
const VERIFIED_KEY = "gac_signin_verified";
// The last sign-in the system checked on this phone, so the app can open for a while with no connection.
const SAVED_SESSION_KEY = "gac_staff_saved";
interface SavedStaff extends SavedSession {
  staff: Staff;
  deviceApproved: boolean;
}

async function savedStaff(): Promise<SavedStaff | null> {
  try {
    const text = await AsyncStorage.getItem(SAVED_SESSION_KEY);
    const saved = text ? (JSON.parse(text) as SavedStaff) : null;
    return saved && typeof saved.userId === "string" && typeof saved.staff?.email === "string" ? saved : null;
  } catch {
    return null;
  }
}

export interface Staff {
  name: string;
  department: string | null;
  role: string | null;
  email: string;
  /** A sign-in that may only look at Dashboard, Inventory, Quality and Store. */
  viewOnly: boolean;
  /** Where a new staff member's first sign-in details stand; "none" for everyone else and for an older backend. */
  onboarding?: string;
}

export type StaffPhase =
  | { kind: "loading" }
  | { kind: "signedOut"; notice: string | null }
  | { kind: "code"; staff: Staff; sentToPhone: boolean | null }
  | { kind: "ready"; staff: Staff; deviceApproved: boolean; /** Opened on the last checked sign-in, with no connection. */ offline?: boolean }
  | { kind: "unavailable"; message: string };

interface StaffSessionValue {
  phase: StaffPhase;
  /** Resolves with a message to show when sign-in did not go through. */
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Sends a fresh code; resolves with a message when it could not be sent. */
  resendCode: () => Promise<string | null>;
  /** Resolves with a message when the code was not accepted. */
  submitCode: (code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  retry: () => Promise<void>;
  /** Fingerprint or face sign-in on this phone. */
  quick: {
    /** True right after a password sign-in on an approved phone, until the person turns it on or skips. */
    offered: boolean;
    /** The email it is on for, when the sign-in screen can use it; otherwise null. */
    readyFor: string | null;
    /** Signs in with the fingerprint or face; resolves with a message when it did not go through. */
    signIn: () => Promise<string | null>;
    /** Resolves false when the phone did not save it. */
    turnOn: () => Promise<boolean>;
    skip: () => Promise<void>;
    turnOff: () => Promise<void>;
  };
}

const StaffSessionContext = createContext<StaffSessionValue | null>(null);

const BLOCKED: Record<string, string> = {
  disabled: "Your account has been disabled. Please contact an administrator.",
  no_staff_record: "This sign-in has no active staff record. Please contact an administrator.",
  device_blocked: "This phone was rejected for your account. Contact IT support if this was a mistake.",
};
const NO_CONNECTION = "We could not reach Great Agro Coffee. Check your connection and try again.";
const NO_BACKEND = "Sign-in is not available in this preview.";

function staffOf(result: CheckStaffSessionOutput): Staff {
  const email = result.email ?? "";
  return {
    name: result.name || email.split("@")[0] || "Staff",
    department: result.department,
    role: result.role,
    email,
    // An older backend does not send it.
    viewOnly: result.viewOnly === true,
    onboarding: result.onboarding ?? "none",
  };
}

function failureMessage(error: unknown): string {
  if (error instanceof BackendUnavailableError) return NO_BACKEND;
  if (error instanceof UpdateRequiredError) return "Update the app to continue.";
  return NO_CONNECTION;
}

export function StaffSessionProvider({ children }: { children: ReactNode }) {
  const [phase, showPhase] = useState<StaffPhase>({ kind: "loading" });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  // Also kept at once, so code that runs straight after a check reads the phase it just set.
  const setPhase = useCallback((next: StaffPhase | ((current: StaffPhase) => StaffPhase)) => {
    showPhase((current) => {
      const value = typeof next === "function" ? next(current) : next;
      phaseRef.current = value;
      return value;
    });
  }, []);
  // While a sign-in or check is in flight, sign-out events it causes itself must not reset the screen.
  const busy = useRef(false);
  // What the person just typed, held in memory only until they turn fingerprint sign-in on or skip it.
  const held = useRef<{ email: string; password: string } | null>(null);
  const [offered, setOffered] = useState(false);
  const [readyFor, setReadyFor] = useState<string | null>(null);

  const refreshQuick = useCallback(async () => {
    const owner = await quickSignInOwner();
    setReadyFor(quickSignInReady(owner, phoneCanConfirm()) ? owner : null);
  }, []);
  useEffect(() => {
    void refreshQuick();
  }, [refreshQuick]);

  /** The system checked this sign-in: open the app and remember it for a time with no connection. */
  const enter = useCallback(
    (staff: Staff, deviceApproved: boolean, userId: string | undefined) => {
      setOfflineOwner(staff.email);
      if (userId) {
        const saved: SavedStaff = { userId, staff, deviceApproved, at: new Date().toISOString() };
        void AsyncStorage.setItem(SAVED_SESSION_KEY, JSON.stringify(saved)).catch(() => undefined);
      }
      setPhase({ kind: "ready", staff, deviceApproved });
    },
    [setPhase],
  );

  /** With no connection: open on the last checked sign-in when it is recent enough. True when it opened. */
  const enterOffline = useCallback(
    async (userId: string | null): Promise<boolean> => {
      const saved = await savedStaff();
      if (!saved || !offlineOpenAllowed(saved, userId, Date.now())) return false;
      setOfflineOwner(saved.staff.email);
      setPhase({ kind: "ready", staff: saved.staff, deviceApproved: saved.deviceApproved, offline: true });
      return true;
    },
    [setPhase],
  );

  const leave = useCallback(async (notice: string | null) => {
    held.current = null;
    setOffered(false);
    // The saved copies of records leave the phone with the person; entries never sent stay for their next sign-in.
    const saved = await savedStaff();
    await forgetSaved(saved?.staff.email ?? null);
    setOfflineOwner(null);
    await AsyncStorage.removeItem(SAVED_SESSION_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(VERIFIED_KEY).catch(() => undefined);
    // While the session still stands: this phone stops ringing for the person leaving.
    await forgetThisPhone();
    await endSession().catch(() => undefined);
    setPhase({ kind: "signedOut", notice });
  }, []);

  const requestCode = useCallback(async (): Promise<{ sent: boolean; sentToPhone: boolean }> => {
    try {
      return await sendSignInCode();
    } catch {
      return { sent: false, sentToPhone: false };
    }
  }, []);

  /** Runs the account and phone checks for the current session. Returns a message when sign-in must stop. */
  const check = useCallback(
    async (freshSignIn: boolean, quiet = false): Promise<string | null> => {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        // An expired sign-in that could not be renewed for lack of a connection is not a sign-out.
        if (!freshSignIn && sessionError?.name === "AuthRetryableFetchError" && (quiet || (await enterOffline(null)))) return null;
        setPhase({ kind: "signedOut", notice: null });
        return null;
      }
      let result: CheckStaffSessionOutput;
      try {
        result = await checkStaffSession({ deviceId: await getDeviceId(), ...deviceDetails(), freshSignIn });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          const message = "Your sign-in has expired. Please sign in again.";
          await leave(message);
          return message;
        }
        // A background re-check that cannot reach the server leaves the open screen as it is.
        if (quiet) return null;
        if (!freshSignIn && isOffline(error) && (await enterOffline(user.id))) return null;
        const message = failureMessage(error);
        if (freshSignIn) {
          await leave(message);
          return message;
        }
        setPhase({ kind: "unavailable", message });
        return message;
      }

      const blocked = BLOCKED[result.access];
      if (blocked) {
        // A disabled account or rejected phone loses its fingerprint sign-in with it.
        await turnOffQuickSignIn();
        await refreshQuick();
        await leave(blocked);
        return blocked;
      }
      const staff = staffOf(result);
      if (result.access === "granted") {
        enter(staff, true, user.id);
        return null;
      }
      if (result.access === "code_required") {
        const verified = freshSignIn ? null : await AsyncStorage.getItem(VERIFIED_KEY).catch(() => null);
        if (verified === user.id) {
          enter(staff, false, user.id);
          return null;
        }
        if (quiet) return null;
        const code = await requestCode();
        setPhase({ kind: "code", staff, sentToPhone: code.sent ? code.sentToPhone : null });
        return null;
      }
      // An answer this version of the app does not know: never let it through.
      const message = "Update the app to continue.";
      if (quiet) return null;
      if (freshSignIn) await leave(message);
      else setPhase({ kind: "unavailable", message });
      return message;
    },
    [enter, enterOffline, leave, requestCode, refreshQuick],
  );

  useEffect(() => {
    busy.current = true;
    check(false)
      .catch(() => setPhase({ kind: "unavailable", message: NO_CONNECTION }))
      .finally(() => {
        busy.current = false;
      });
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !busy.current) {
        setPhase((current) => (current.kind === "signedOut" ? current : { kind: "signedOut", notice: null }));
      }
    });
    // Coming back to the app re-checks the account, so a disabled account or rejected phone is signed out.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || phaseRef.current.kind !== "ready" || busy.current) return;
      busy.current = true;
      check(false, true)
        .catch(() => undefined)
        .finally(() => {
          busy.current = false;
        });
    });
    return () => {
      data.subscription.unsubscribe();
      subscription.remove();
    };
  }, [check]);

  const signInWith = useCallback(
    async (typedEmail: string, password: string, viaFingerprint: boolean): Promise<string | null> => {
      const typed = typedEmail.trim().toLowerCase();
      if (!typed || !password) return "Enter your email and password.";
      busy.current = true;
      try {
        let email = typed;
        try {
          email = (await resolveSignInEmail({ email: typed })).email || typed;
        } catch (error) {
          if (error instanceof BackendUnavailableError) return NO_BACKEND;
          // Sign-in still works with the main email when the alternate-email lookup cannot be reached.
        }
        await AsyncStorage.removeItem(VERIFIED_KEY).catch(() => undefined);
        try {
          await passwordSignIn(email, password);
        } catch (error) {
          const text = error instanceof Error ? error.message : "";
          if (/invalid login/i.test(text)) return "Invalid email or password.";
          if (/too many|rate limit/i.test(text)) return "Too many attempts. Please try again later.";
          if (/not confirmed/i.test(text)) return "Confirm your email from the link we sent before signing in.";
          return NO_CONNECTION;
        }
        const { data } = await supabase.auth.getSession();
        if (data.session?.user.user_metadata?.["requires_password_change"] === true) {
          const message = "You need to set a new password first. Sign in on the website to change it, then return here.";
          await leave(message);
          return message;
        }
        const problem = await check(true);
        if (problem || viaFingerprint) return problem;
        // Signed in with the password on an approved phone: offer the fingerprint for next time.
        const now = phaseRef.current;
        const offer = offerQuickSignIn({
          deviceApproved: now.kind === "ready" && now.deviceApproved,
          phoneCanConfirm: phoneCanConfirm(),
          owner: await quickSignInOwner(),
          email,
          skippedBy: await quickSignInSkippedBy(),
        });
        held.current = offer ? { email, password } : null;
        setOffered(offer);
        return null;
      } finally {
        busy.current = false;
      }
    },
    [check, leave],
  );

  const signIn = useCallback((email: string, password: string) => signInWith(email, password, false), [signInWith]);

  const quickSignIn = useCallback(async (): Promise<string | null> => {
    const saved = await readQuickSignIn("Sign in to Great Agro Coffee");
    if (saved.kind === "cancelled") return "Your fingerprint or face was not confirmed. Try again, or use your password.";
    if (saved.kind === "gone") {
      await turnOffQuickSignIn();
      await refreshQuick();
      return "Fingerprint sign-in is no longer set up on this phone. Sign in with your password to turn it on again.";
    }
    const problem = await signInWith(saved.email, saved.password, true);
    if (problem === "Invalid email or password.") {
      await turnOffQuickSignIn();
      await refreshQuick();
      return "Your password has changed. Sign in with your new password to turn fingerprint sign-in on again.";
    }
    return problem;
  }, [refreshQuick, signInWith]);

  const turnOnQuick = useCallback(async (): Promise<boolean> => {
    const kept = held.current;
    if (!kept) return false;
    if (!(await turnOnQuickSignIn(kept.email, kept.password))) return false;
    held.current = null;
    setOffered(false);
    await refreshQuick();
    return true;
  }, [refreshQuick]);

  const skipQuick = useCallback(async () => {
    const kept = held.current;
    held.current = null;
    setOffered(false);
    if (kept) await skipQuickSignIn(kept.email);
  }, []);

  const turnOffQuick = useCallback(async () => {
    await turnOffQuickSignIn();
    await refreshQuick();
  }, [refreshQuick]);

  const resendCode = useCallback(async (): Promise<string | null> => {
    const current = phaseRef.current;
    if (current.kind !== "code") return null;
    const code = await requestCode();
    setPhase({ kind: "code", staff: current.staff, sentToPhone: code.sent ? code.sentToPhone : null });
    return code.sent ? null : "The code could not be sent. Please try again.";
  }, [requestCode]);

  const submitCode = useCallback(async (code: string): Promise<string | null> => {
    const current = phaseRef.current;
    if (current.kind !== "code") return null;
    try {
      const result = await verifySignInCode({ code: code.trim() });
      if (!result.verified) return result.message ?? "That code is not correct.";
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) return "Enter the 4-digit code.";
      return failureMessage(error);
    }
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (userId) await AsyncStorage.setItem(VERIFIED_KEY, userId).catch(() => undefined);
    enter(current.staff, false, userId);
    return null;
  }, [enter]);

  const signOut = useCallback(() => leave(null), [leave]);

  const retry = useCallback(async () => {
    setPhase({ kind: "loading" });
    busy.current = true;
    try {
      await check(false);
    } catch {
      setPhase({ kind: "unavailable", message: NO_CONNECTION });
    } finally {
      busy.current = false;
    }
  }, [check]);

  const value = useMemo(
    () => ({
      phase,
      signIn,
      resendCode,
      submitCode,
      signOut,
      retry,
      quick: { offered, readyFor, signIn: quickSignIn, turnOn: turnOnQuick, skip: skipQuick, turnOff: turnOffQuick },
    }),
    [phase, signIn, resendCode, submitCode, signOut, retry, offered, readyFor, quickSignIn, turnOnQuick, skipQuick, turnOffQuick],
  );
  return <StaffSessionContext.Provider value={value}>{children}</StaffSessionContext.Provider>;
}

export function useStaffSession(): StaffSessionValue {
  const value = useContext(StaffSessionContext);
  if (!value) throw new Error("useStaffSession must be used inside StaffSessionProvider");
  return value;
}
