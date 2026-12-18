import { useSyncExternalStore } from "react";

import { listPendingApprovals, type ListPendingApprovalsOutput } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";

export type Approval = ListPendingApprovalsOutput["items"][number];

export type ApprovalsState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; items: Approval[] };

// One list shared by the approvals screen and the request screen, so a request opens with what was just read.
let state: ApprovalsState = { kind: "idle" };
const listeners = new Set<() => void>();

function set(next: ApprovalsState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Reads the list again. A quiet refresh that fails keeps what is on screen. The error is thrown for sign-in checks. */
export async function loadApprovals(quiet: boolean): Promise<void> {
  if (!quiet || state.kind !== "ready") set({ kind: "loading" });
  try {
    set({ kind: "ready", items: (await listPendingApprovals()).items });
  } catch (error) {
    if (state.kind !== "ready") {
      set({
        kind: "error",
        message:
          error instanceof BackendUnavailableError
            ? "Approvals are not available here."
            : "We could not load the requests. Check your connection and try again.",
      });
    }
    throw error;
  }
}

/** Takes a decided request off the list at once. */
export function removeApproval(ref: string) {
  if (state.kind === "ready") set({ kind: "ready", items: state.items.filter((item) => item.ref !== ref) });
}

export function clearApprovals() {
  set({ kind: "idle" });
}

export function useApprovals(): ApprovalsState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
