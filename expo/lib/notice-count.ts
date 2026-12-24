import { useSyncExternalStore } from "react";

/** How many system notifications this person has not read; the home screen and the list share one number. */
let count = 0;
const listeners = new Set<() => void>();

export function setNoticeCount(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((listener) => listener());
}

export function useNoticeCount(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
  );
}

/**
 * The unread notification to announce: the newest one not seen at the last look. Nothing on the first look,
 * so opening the app does not announce what was already waiting.
 */
export function newNotice<T extends { id: string; read: boolean }>(seen: readonly string[] | null, notices: readonly T[]): T | null {
  if (seen === null) return null;
  return notices.find((notice) => !notice.read && !seen.includes(notice.id)) ?? null;
}
