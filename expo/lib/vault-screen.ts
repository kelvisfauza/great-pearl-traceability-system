// What every screen inside the open vault shares: who is signed in, leaving for the PIN step when the vault
// has closed, and turning a failed call into words (or into leaving, when the server says the vault is shut).
import { useRouter } from "expo-router";
import { useCallback, useEffect } from "react";

import { ApiError } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useStaffSession } from "@/lib/staff-session";
import { closeVault, touchVault, vaultIsOpen } from "@/lib/vault-lock";

export function useVaultScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const ready = phase.kind === "ready";
  const me = phase.kind === "ready" ? phase.staff.email : "";

  // The vault closes by itself after five minutes without a touch, on every screen inside it.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!vaultIsOpen(me)) router.replace("/vault");
    }, 5000);
    return () => clearInterval(timer);
  }, [me, router]);

  /** Null when the screen is leaving (signed out, or the vault is shut); otherwise what to tell the person. */
  const failure = useCallback(
    (error: unknown, what: string): string | null => {
      if (error instanceof ApiError && error.status === 401) {
        void recheckSession();
        return null;
      }
      if (error instanceof ApiError && error.status === 403) {
        closeVault();
        router.replace("/vault");
        return null;
      }
      return error instanceof BackendUnavailableError ? "This is not available here." : `We could not ${what}. Check your connection and try again.`;
    },
    [recheckSession, router],
  );

  return { ready, me, open: vaultIsOpen(me), touch: () => touchVault(me), failure, router };
}
