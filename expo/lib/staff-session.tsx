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
import { forgetThisPhone } from "@/lib/push";
import { signIn as passwordSignIn, signOut as endSession } from "@/lib/supabase-auth";

// Remembers that this account already passed the code on this phone, so reopening the app does not ask again.
const VERIFIED_KEY = "gac_signin_verified";

export interface Staff {
  name: string;
  department: string | null;
  role: string | null;
  email: string;
}

export type StaffPhase =
  | { kind: "loading" }
  | { kind: "signedOut"; notice: string | null }
  | { kind: "code"; staff: Staff; sentToPhone: boolean | null }
  | { kind: "ready"; staff: Staff; deviceApproved: boolean }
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
  };
}

function failureMessage(error: unknown): string {
  if (error instanceof BackendUnavailableError) return NO_BACKEND;
  if (error instanceof UpdateRequiredError) return "Update the app to continue.";
  return NO_CONNECTION;
}

export function StaffSessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<StaffPhase>({ kind: "loading" });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  // While a sign-in or check is in flight, sign-out events it causes itself must not reset the screen.
  const busy = useRef(false);

  const leave = useCallback(async (notice: string | null) => {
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
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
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
        await leave(blocked);
        return blocked;
      }
      const staff = staffOf(result);
      if (result.access === "granted") {
        setPhase({ kind: "ready", staff, deviceApproved: true });
        return null;
      }
      if (result.access === "code_required") {
        const verified = freshSignIn ? null : await AsyncStorage.getItem(VERIFIED_KEY).catch(() => null);
        if (verified === user.id) {
          setPhase({ kind: "ready", staff, deviceApproved: false });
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
    [leave, requestCode],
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

  const signIn = useCallback(
    async (typedEmail: string, password: string): Promise<string | null> => {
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
        return await check(true);
      } finally {
        busy.current = false;
      }
    },
    [check, leave],
  );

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
    setPhase({ kind: "ready", staff: current.staff, deviceApproved: false });
    return null;
  }, []);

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
    () => ({ phase, signIn, resendCode, submitCode, signOut, retry }),
    [phase, signIn, resendCode, submitCode, signOut, retry],
  );
  return <StaffSessionContext.Provider value={value}>{children}</StaffSessionContext.Provider>;
}

export function useStaffSession(): StaffSessionValue {
  const value = useContext(StaffSessionContext);
  if (!value) throw new Error("useStaffSession must be used inside StaffSessionProvider");
  return value;
}
